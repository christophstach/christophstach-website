import { Clock, Effect } from "effect";
import { and, eq, sql } from "drizzle-orm";
import {
  DEFAULT_CV_LAYOUT,
  normalizeCvLayout,
} from "@christophstach/contracts/data/cv-print-layout";
import type { Cv, EntryPick } from "@christophstach/contracts/data/cvs";
import { type PrintedCv, printCvEffect } from "@christophstach/contracts/lib/cv";
import { cvEntryPicks, cvs } from "../../server/db/schema.ts";
import { type JobClaim, markDone, owned } from "../background-jobs.ts";
import { Deployment } from "../deployment.ts";
import { type Database, dbQuery, isUniqueViolation } from "../effect/db.ts";
import {
  BadRequestError,
  type ConfigError,
  ConflictError,
  DatabaseError,
  NotFoundError,
} from "../effect/errors.ts";
import { cvInputs } from "../print/inputs.ts";
import { stored } from "../stored/cv.ts";
import type { CvBody } from "./bodies.ts";
import { loadCvContentEffect } from "./cv-content.ts";

type Section = "experience" | "education";
/** The two public roles a CV can hold, each held by exactly one CV. */
type Mark = "isPrimary" | "isWebsite";
type CvRow = typeof cvs.$inferSelect & {
  entries: (typeof cvEntryPicks.$inferSelect)[];
};

type SaveCvOutcome = { ok: true } | { ok: false; reason: "conflict" | "not_found" };

const SECTIONS: Section[] = ["experience", "education"];

function picks(row: CvRow, section: Section): EntryPick[] {
  return row.entries
    .filter((entry) => entry.section === section)
    .toSorted((first, second) => first.position - second.position)
    .map((entry) => ({ id: entry.entryId, bullets: entry.bullets }));
}

function toCv(row: CvRow): Cv {
  return {
    id: row.id,
    label: row.label,
    note: row.note,
    role: row.role,
    summary: row.summary,
    coreTechnologies: row.coreTechnologies,
    experience: picks(row, "experience"),
    education: picks(row, "education"),
    projects: row.projects,
    skills: row.skills,
    layout: normalizeCvLayout(row.layout),
  };
}

function cvNotFound(id: string): NotFoundError {
  return new NotFoundError({ message: `No CV "${id}".` });
}

function entryRows(cv: CvBody) {
  return SECTIONS.flatMap((section) =>
    cv[section].map((pick, position) => ({
      cvId: cv.id,
      section,
      position,
      entryId: pick.id,
      bullets: pick.bullets,
    })),
  );
}

function cvColumns(cv: CvBody) {
  return {
    label: cv.label,
    note: cv.note,
    role: cv.role,
    summary: cv.summary,
    ...(cv.coreTechnologies ? { coreTechnologies: cv.coreTechnologies } : {}),
    projects: cv.projects,
    skills: cv.skills,
    ...(cv.layout ? { layout: cv.layout } : {}),
    // The stored page check no longer matches the content.
    pageFills: [],
    updatedAt: new Date(),
  };
}

/**
 * All CVs, oldest first, each with when it was last saved and its last
 * page check (empty if there was none on this build); and the ids of the
 * primary and the website one.
 */
const listCvsEffect = Effect.fn("cvs.listCvs")(function* () {
  const { webBuild } = yield* Deployment;
  const rows = yield* dbQuery(
    (db) =>
      db.query.cvs.findMany({
        with: { entries: true },
        orderBy: { createdAt: "asc", id: "asc" },
      }),
    "Failed to list CVs.",
  ).pipe(stored.cvs);

  return {
    cvs: rows.map((row) => ({
      ...toCv(row),
      updatedAt: row.updatedAt.toISOString(),
      pageFills: row.pageFillsBuild === webBuild ? row.pageFills : [],
    })),
    primaryId: rows.find((row) => row.isPrimary)?.id ?? "",
    websiteId: rows.find((row) => row.isWebsite)?.id ?? "",
  };
});

/** The CV with this id; a 404 error if there is none. */
const requireCvEffect = Effect.fn("cvs.requireCv")(function* (
  id: string,
): Effect.fn.Return<Cv, NotFoundError | DatabaseError | ConfigError, Database> {
  const row = yield* dbQuery(
    (db) =>
      db.query.cvs.findFirst({
        where: { id },
        with: { entries: true },
      }),
    `Failed to load CV "${id}".`,
  ).pipe(stored.cv);

  if (!row) {
    return yield* cvNotFound(id);
  }

  return toCv(row);
});

/**
 * The CV holding a public role: isPrimary for /cv-print and the
 * downloadable PDF, isWebsite for /curriculum.
 */
const requireMarkedCvEffect = Effect.fn("cvs.requireMarkedCv")(function* (
  mark: Mark,
): Effect.fn.Return<Cv, DatabaseError | ConfigError, Database> {
  const row = yield* dbQuery(
    (db) =>
      db.query.cvs.findFirst({
        where: { [mark]: true },
        with: { entries: true },
      }),
    `Failed to load CV marked ${mark}.`,
  ).pipe(stored.cv);

  if (!row) {
    return yield* new DatabaseError({ message: `No CV is marked ${mark}.` });
  }

  return toCv(row);
});

/**
 * Writes a CV and replaces its entries in one transaction. Content is
 * checked against cv.ts first, so a stored CV always prints.
 */
const saveCvEffect = Effect.fn("cvs.saveCv")(function* (
  cv: CvBody,
  { create }: { create: boolean },
): Effect.fn.Return<
  void,
  BadRequestError | ConflictError | NotFoundError | DatabaseError | ConfigError,
  Database
> {
  const content = yield* loadCvContentEffect();

  yield* printCvEffect(
    {
      ...cv,
      coreTechnologies: cv.coreTechnologies ?? [],
      layout: cv.layout ?? DEFAULT_CV_LAYOUT,
    },
    content,
  ).pipe(
    Effect.catchTag(
      "CvPrintError",
      (error) => new BadRequestError({ message: error.message, cause: error }),
    ),
  );

  const outcome = yield* dbQuery<SaveCvOutcome>(async (tx) => {
    // A duplicate INSERT must fail the entire batch before existing picks change.
    const write = create
      ? tx
          .insert(cvs)
          .values({ id: cv.id, ...cvColumns(cv) })
          .returning({ id: cvs.id })
      : tx.update(cvs).set(cvColumns(cv)).where(eq(cvs.id, cv.id)).returning({ id: cvs.id });
    const rows = entryRows(cv);
    const [written] = await tx.batch([
      write,
      tx.delete(cvEntryPicks).where(eq(cvEntryPicks.cvId, cv.id)),
      ...rows.map((row) =>
        tx.insert(cvEntryPicks)
          .select(sql`select ${row.cvId}, ${row.section}, ${row.position}, ${row.entryId}, ${JSON.stringify(row.bullets)}
           where exists (select 1 from ${cvs} where ${cvs.id} = ${cv.id})`),
      ),
    ]);
    if (written.length === 0) return { ok: false, reason: "not_found" };
    return { ok: true };
  }, `Failed to save CV "${cv.id}".`).pipe(
    Effect.catchTag("DatabaseError", (error): Effect.Effect<never, ConflictError | DatabaseError> =>
      isUniqueViolation(error)
        ? new ConflictError({ message: `CV "${cv.id}" exists.`, cause: error })
        : error,
    ),
  );

  if (!outcome.ok) {
    if (outcome.reason === "conflict") {
      return yield* new ConflictError({ message: `CV "${cv.id}" exists.` });
    }

    return yield* cvNotFound(cv.id);
  }

  return undefined;
});

/** A CV's printed content, resolved against the content in the database. */
const printStoredCvEffect = Effect.fn("cvs.printStoredCv")(function* (
  cv: Cv,
): Effect.fn.Return<PrintedCv, BadRequestError | DatabaseError | ConfigError, Database> {
  const content = yield* loadCvContentEffect();

  return yield* printCvEffect(cv, content).pipe(
    Effect.catchTag(
      "CvPrintError",
      (error) => new BadRequestError({ message: error.message, cause: error }),
    ),
  );
});

/**
 * Remembers the result of a page check, so the admin overview can show it;
 * not if another run took the check over or what it printed changed since.
 */
const storePageFillsEffect = Effect.fn("cvs.storePageFills")(function* (
  id: string,
  fills: number[],
  { claim, inputs }: { claim: JobClaim; inputs: string },
): Effect.fn.Return<void, DatabaseError | ConfigError, Database | Deployment> {
  const { webBuild } = yield* Deployment;
  const now = yield* Clock.currentTimeMillis;

  yield* dbQuery(
    (db) =>
      db.batch([
        db
          .update(cvs)
          .set({ pageFills: fills, pageFillsBuild: webBuild })
          .where(and(eq(cvs.id, id), owned(claim, claim.entity), sql`${cvInputs(id)} = ${inputs}`)),
        markDone(db, [claim], now),
      ]),
    `Failed to store page fills for CV "${id}".`,
  );
});

/** Gives this CV a public role; the CV that held it loses it. */
const markCvEffect = Effect.fn("cvs.markCv")(function* (
  id: string,
  mark: Mark,
): Effect.fn.Return<void, NotFoundError | ConflictError | DatabaseError | ConfigError, Database> {
  // Guard both statements against a missing target. Each role has a partial unique index.
  const [, assigned] = yield* dbQuery(
    (tx) =>
      tx.batch([
        tx
          .update(cvs)
          .set({ [mark]: false })
          .where(sql`${cvs.id} <> ${id} and exists (select 1 from ${cvs} where ${cvs.id} = ${id})`),
        tx
          .update(cvs)
          .set({ [mark]: true })
          .where(eq(cvs.id, id))
          .returning({ id: cvs.id }),
      ]),
    `Failed to mark CV "${id}" as ${mark}.`,
  ).pipe(
    Effect.catchTag("DatabaseError", (error): Effect.Effect<never, ConflictError | DatabaseError> =>
      isUniqueViolation(error)
        ? new ConflictError({ message: `Another CV already holds ${mark}.`, cause: error })
        : error,
    ),
  );
  if (assigned.length === 0) return yield* cvNotFound(id);
  return undefined;
});

/** Deletes a CV, but never one with a public role: the site needs it. */
const deleteCvEffect = Effect.fn("cvs.deleteCv")(function* (
  id: string,
): Effect.fn.Return<void, NotFoundError | ConflictError | DatabaseError | ConfigError, Database> {
  const deleted = yield* dbQuery(
    (db) =>
      db
        .delete(cvs)
        .where(sql`${cvs.id} = ${id} and not ${cvs.isPrimary} and not ${cvs.isWebsite}`)
        .returning({ id: cvs.id }),
    `Failed to delete CV "${id}".`,
  );

  if (deleted.length === 0) {
    yield* requireCvEffect(id);

    return yield* new ConflictError({
      message:
        "The primary and the website CV can't be deleted. Give the role to another CV first.",
    });
  }

  return undefined;
});

/** Fails with 400 unless the id is empty or names a stored CV. */
const requireLinkedCvEffect = Effect.fn("cvs.requireLinkedCv")(function* (
  cvId: string,
): Effect.fn.Return<void, BadRequestError | DatabaseError | ConfigError, Database> {
  if (!cvId) {
    return undefined;
  }

  const [row] = yield* dbQuery(
    (db) => db.select({ id: cvs.id }).from(cvs).where(eq(cvs.id, cvId)),
    `Failed to verify linked CV "${cvId}".`,
  );

  if (!row) {
    return yield* new BadRequestError({ message: `No CV "${cvId}".` });
  }

  return undefined;
});

export type { Mark };
export {
  deleteCvEffect,
  listCvsEffect,
  markCvEffect,
  printStoredCvEffect,
  requireCvEffect,
  requireLinkedCvEffect,
  requireMarkedCvEffect,
  saveCvEffect,
  storePageFillsEffect,
};
