import { stored } from "../stored/applications.ts";
import { Clock, Effect } from "effect";
import type {
  CoverLetter,
  CoverLetterRecord,
  PrintedCoverLetter,
} from "@christophstach/contracts/data/cover-letters";
import { applications, coverLetters } from "../../server/db/schema.ts";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { type JobClaim, markDone, owned } from "../background-jobs.ts";
import { requireCvEffect } from "../cv/cvs.ts";
import { Deployment } from "../deployment.ts";
import { type Database, dbQuery, isUniqueViolation } from "../effect/db.ts";
import {
  BadRequestError,
  type ConfigError,
  ConflictError,
  type DatabaseError,
  NotFoundError,
} from "../effect/errors.ts";
import { findApplicationEffect } from "./applications.ts";
import { loadProfileEffect } from "../profile/profile.ts";
import { letterInputs } from "../print/inputs.ts";
import { printedLetter } from "@christophstach/contracts/lib/cover-letter";

type LetterRow = typeof coverLetters.$inferSelect;

type SaveCoverLetterOutcome =
  | { readonly _tag: "Saved" }
  | { readonly _tag: "ApplicationHasLetter"; readonly otherId: string }
  | { readonly _tag: "AlreadyExists" }
  | { readonly _tag: "NotFound" };

function toLetter(row: LetterRow): CoverLetter {
  return {
    id: row.id,
    label: row.label,
    note: row.note,
    applicationId: row.applicationId,
    recipient: row.recipient,
    language: row.language,
    letterDate: row.letterDate,
    subject: row.subject,
    salutation: row.salutation,
    body: row.body,
    closing: row.closing,
  };
}

function notFound(id: string) {
  return new NotFoundError({ message: `No cover letter "${id}".` });
}

/** All cover letters, newest first, each with its page check on this build and its job. */
const listCoverLettersEffect = Effect.fn("coverLetters.listCoverLetters")(
  function* (): Effect.fn.Return<
    CoverLetterRecord[],
    DatabaseError | ConfigError,
    Database | Deployment
  > {
    const { webBuild } = yield* Deployment;
    const rows = yield* dbQuery(
      (db) =>
        db
          .select({
            letter: coverLetters,
            company: applications.company,
            jobTitle: applications.jobTitle,
          })
          .from(coverLetters)
          .innerJoin(applications, eq(coverLetters.applicationId, applications.id))
          .orderBy(desc(coverLetters.createdAt), asc(coverLetters.id)),
      "Failed to list cover letters.",
    ).pipe(stored.letterList);

    return rows.map(({ letter, company, jobTitle }) =>
      Object.assign(toLetter(letter), {
        pageFills: letter.pageFillsBuild === webBuild ? letter.pageFills : [],
        application: { company, jobTitle },
      }),
    );
  },
);

/** The cover letter with this id; a 404 error if there is none. */
const requireCoverLetterEffect = Effect.fn("coverLetters.requireCoverLetter")(function* (
  id: string,
): Effect.fn.Return<CoverLetter, NotFoundError | DatabaseError | ConfigError, Database> {
  const [row] = yield* dbQuery(
    (db) => db.select().from(coverLetters).where(eq(coverLetters.id, id)),
    `Failed to load cover letter "${id}".`,
  ).pipe(stored.letters);

  if (!row) {
    return yield* notFound(id);
  }

  return toLetter(row);
});

function letterColumns(letter: CoverLetter) {
  // A saved letter has to be measured again.
  return { ...letter, pageFills: [], pageFillsBuild: "", updatedAt: new Date() };
}

/** Creates a cover letter (409 if the id is taken) or updates one (404 if missing). */
const saveCoverLetterEffect = Effect.fn("coverLetters.saveCoverLetter")(function* (
  letter: CoverLetter,
  { create }: { create: boolean },
): Effect.fn.Return<
  void,
  BadRequestError | ConflictError | NotFoundError | DatabaseError | ConfigError,
  Database
> {
  const application = yield* findApplicationEffect(letter.applicationId);

  if (application === undefined) {
    return yield* new BadRequestError({ message: `No application "${letter.applicationId}".` });
  }

  const outcome = yield* dbQuery<SaveCoverLetterOutcome>(async (tx) => {
    // An application has at most one letter.
    const [other] = await tx
      .select({ id: coverLetters.id })
      .from(coverLetters)
      .where(
        and(eq(coverLetters.applicationId, letter.applicationId), ne(coverLetters.id, letter.id)),
      );

    if (other !== undefined) {
      return { _tag: "ApplicationHasLetter", otherId: other.id };
    }

    const written = create
      ? await tx
          .insert(coverLetters)
          .values(letterColumns(letter))
          .onConflictDoNothing({ target: coverLetters.id })
          .returning({ id: coverLetters.id })
      : await tx
          .update(coverLetters)
          .set(letterColumns(letter))
          .where(eq(coverLetters.id, letter.id))
          .returning({ id: coverLetters.id });

    if (written.length === 0) {
      return create ? { _tag: "AlreadyExists" } : { _tag: "NotFound" };
    }

    return { _tag: "Saved" };
  }, `Failed to save cover letter "${letter.id}".`).pipe(
    Effect.catchTag("DatabaseError", (error) =>
      Effect.gen(function* () {
        if (isUniqueViolation(error)) {
          return yield* new ConflictError({
            message: `Application "${letter.applicationId}" has a cover letter already.`,
            cause: error,
          });
        }

        return yield* error;
      }),
    ),
  );

  if (outcome._tag === "ApplicationHasLetter") {
    return yield* new ConflictError({
      message: `Application "${letter.applicationId}" has a cover letter already: "${outcome.otherId}".`,
    });
  }

  if (outcome._tag === "AlreadyExists") {
    return yield* new ConflictError({ message: `Cover letter "${letter.id}" exists.` });
  }

  if (outcome._tag === "NotFound") {
    return yield* notFound(letter.id);
  }

  return undefined;
});

const deleteCoverLetterEffect = Effect.fn("coverLetters.deleteCoverLetter")(function* (
  id: string,
): Effect.fn.Return<void, NotFoundError | DatabaseError | ConfigError, Database> {
  const deleted = yield* dbQuery(
    (db) =>
      db.delete(coverLetters).where(eq(coverLetters.id, id)).returning({ id: coverLetters.id }),
    `Failed to delete cover letter "${id}".`,
  );

  if (deleted.length === 0) {
    return yield* notFound(id);
  }

  return undefined;
});

/**
 * Stores how full each page was, marked with the build that printed it; not if
 * another run took the check over or what it printed changed since.
 */
const storeCoverLetterFillsEffect = Effect.fn("coverLetters.storeCoverLetterFills")(function* (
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
          .update(coverLetters)
          .set({ pageFills: fills, pageFillsBuild: webBuild })
          .where(
            and(
              eq(coverLetters.id, id),
              owned(claim, claim.entity),
              sql`${letterInputs(id)} = ${inputs}`,
            ),
          ),
        markDone(db, [claim], now),
      ]),
    `Failed to store page fills for cover letter "${id}".`,
  );
});

/** What the print page shows; the role is that of the application's CV. */
const printCoverLetterEffect = Effect.fn("coverLetters.printCoverLetter")(function* (
  id: string,
): Effect.fn.Return<PrintedCoverLetter, NotFoundError | DatabaseError | ConfigError, Database> {
  const letter = yield* requireCoverLetterEffect(id);
  const [profile, application] = yield* Effect.all(
    [loadProfileEffect(), findApplicationEffect(letter.applicationId)],
    { concurrency: "unbounded" },
  );
  const cvId = application?.cvId ?? "";
  const cv = cvId === "" ? undefined : yield* requireCvEffect(cvId);

  return printedLetter(letter, profile, cv?.role);
});

export {
  deleteCoverLetterEffect,
  listCoverLettersEffect,
  printCoverLetterEffect,
  requireCoverLetterEffect,
  saveCoverLetterEffect,
  storeCoverLetterFillsEffect,
};
