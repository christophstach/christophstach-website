import { stored } from "../stored/applications.ts";
import { createHash } from "node:crypto";
import { Effect } from "effect";
import { and, desc, eq, isNotNull, notInArray, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { applications, jobPostings } from "../../server/db/schema.ts";
import { SALARY_CURRENCIES } from "@christophstach/contracts/data/postings";
import type {
  JobPosting,
  JobPostingRecord,
  PostingEdit,
} from "@christophstach/contracts/data/postings";
import type { FoundPosting } from "./found.ts";
import type { DatabaseClient } from "../db.ts";
import { type Database, dbQuery } from "../effect/db.ts";
import { type ConfigError, type DatabaseError, NotFoundError } from "../effect/errors.ts";

type PostingRow = typeof jobPostings.$inferSelect;

function toPosting(row: PostingRow): JobPosting {
  return {
    id: row.id,
    collectorId: row.collectorId ?? "",
    source: row.source,
    externalId: row.externalId,
    url: row.url,
    company: row.company,
    title: row.title,
    location: row.location,
    description: row.description,
    adTextUrl: row.adTextUrl,
    adTextCheckedAt: row.adTextCheckedAt?.toISOString() ?? "",
    postedOn: row.postedOn,
    workplace: row.workplace,
    salaryMin: row.salaryMin,
    salaryMax: row.salaryMax,
    salaryCurrency: SALARY_CURRENCIES.find((code) => code === row.salaryCurrency) ?? "",
    status: row.status,
    score:
      row.score === null || row.scoredAt === null
        ? null
        : {
            score: row.score,
            reasons: row.scoreReasons,
            concerns: row.scoreConcerns,
            cvId: row.scoreCvId,
            model: row.scoreModel,
            scoredAt: row.scoredAt.toISOString(),
          },
  };
}

function notFound(id: string): NotFoundError {
  return new NotFoundError({ message: `No posting "${id}".` });
}

/** The posting's slug: LinkedIn's job id, or a short hash of the page's address. */
function postingId(found: Pick<FoundPosting, "source" | "externalId">): string {
  const key = /^\d+$/u.test(found.externalId)
    ? found.externalId
    : createHash("sha256").update(found.externalId).digest("hex").slice(0, 12);

  return `${found.source}-${key}`;
}

/** All postings, newest first, each with the application made from it. */
const listPostingsEffect = Effect.fn("postings.listPostings")(function* (): Effect.fn.Return<
  JobPostingRecord[],
  DatabaseError | ConfigError,
  Database
> {
  const [rows, linked] = yield* Effect.all(
    [
      dbQuery(
        (db) =>
          db.select().from(jobPostings).orderBy(desc(jobPostings.createdAt), desc(jobPostings.id)),
        "Could not list job postings.",
      ).pipe(stored.postings),
      dbQuery(
        (db) =>
          db
            .select({
              id: applications.id,
              status: applications.status,
              postingId: applications.postingId,
            })
            .from(applications)
            .where(isNotNull(applications.postingId)),
        "Could not load applications linked to job postings.",
      ),
    ],
    { concurrency: "unbounded" },
  );
  const applicationOf = new Map(linked.map((row) => [row.postingId, row]));

  return rows.map((row): JobPostingRecord => {
    const application = applicationOf.get(row.id);
    const linkedTo: Pick<JobPostingRecord, "applicationId" | "applicationStatus"> =
      application === undefined
        ? { applicationId: "", applicationStatus: "" }
        : { applicationId: application.id, applicationStatus: application.status };

    return Object.assign(toPosting(row), linkedTo, { createdAt: row.createdAt.toISOString() });
  });
});

const findPostingEffect = Effect.fn("postings.findPosting")(function* (
  id: string,
): Effect.fn.Return<JobPosting | undefined, DatabaseError | ConfigError, Database> {
  const [row] = yield* dbQuery(
    (db) => db.select().from(jobPostings).where(eq(jobPostings.id, id)),
    "Could not load job posting.",
  ).pipe(stored.postings);

  return row === undefined ? undefined : toPosting(row);
});

const requirePostingEffect = Effect.fn("postings.requirePosting")(function* (
  id: string,
): Effect.fn.Return<JobPosting, NotFoundError | DatabaseError | ConfigError, Database> {
  const posting = yield* findPostingEffect(id);

  if (posting === undefined) {
    return yield* notFound(id);
  }

  return posting;
});

/** A text column that keeps its value, or takes the new read's if it is empty. */
function fillEmpty(column: AnySQLiteColumn) {
  return sql`coalesce(nullif(${column}, ''), excluded.${sql.identifier(column.name)})`;
}

/**
 * The earlier of two ISO days, either may be empty. A job in several alerts
 * was posted by the first; Gmail sends the newest mails first.
 */
function earliestDay(column: AnySQLiteColumn, read: SQL) {
  return sql`case when ${column} = '' then ${read} when ${read} = '' then ${column} else min(${column}, ${read}) end`;
}

/** A salary column that takes the new read's only while no salary is stored. */
function fillSalary(column: AnySQLiteColumn) {
  return sql`case when ${jobPostings.salaryMin} is null and ${jobPostings.salaryMax} is null
    then excluded.${sql.identifier(column.name)} else ${column} end`;
}

/**
 * Stores what a collector found. A posting the admin has already (same source
 * and id) keeps its status and edits, and only fills what it lacks: an older
 * read may have had no workplace or salary. Answers which were new.
 */
const addPostingsEffect = Effect.fn("postings.addPostings")((
  found: FoundPosting[],
  collectorId: string | null,
): Effect.Effect<string[], DatabaseError | ConfigError, Database> => {
  if (found.length === 0) {
    return Effect.succeed([]);
  }

  return dbQuery(async (db) => {
    const { existing, writes } = addPostings(db, found, collectorId);
    const [old, ...written] = await db.batch([existing, ...writes]);

    return newIds(old, written);
  }, "Could not save found job postings.");
});

/** The ids `writes` wrote that `existing` didn't have. */
function newIds(old: { id: string }[], written: { id: string }[][]): string[] {
  const existing = new Set(old.map((row) => row.id));

  return written
    .flat()
    .map((row) => row.id)
    .filter((id) => !existing.has(id));
}

/**
 * The statements that store what a collector found. Read existing keys in the
 * same D1 batch as the upserts so concurrent collectors cannot both count a
 * new posting. Keep statements below 100 binds.
 */
function addPostings(db: DatabaseClient, found: FoundPosting[], collectorId: string | null) {
  // One insert can't touch a row twice: a job in two mails of one request counts once.
  const byId = new Map(found.map((posting) => [postingId(posting), posting]));
  const values = Array.from(byId, ([id, posting]) =>
    Object.assign({}, posting, { id, collectorId }),
  );

  return {
    ids: [...byId.keys()],
    existing: db
      .select({ id: jobPostings.id })
      .from(jobPostings)
      .where(
        sql`${jobPostings.id} in (select value from json_each(${JSON.stringify([...byId.keys()])}))`,
      ),
    writes: Array.from({ length: Math.ceil(values.length / 3) }, (_, i) =>
      db
        .insert(jobPostings)
        .values(values.slice(i * 3, i * 3 + 3))
        .onConflictDoUpdate({
          target: [jobPostings.source, jobPostings.externalId],
          set: {
            title: fillEmpty(jobPostings.title),
            company: fillEmpty(jobPostings.company),
            location: fillEmpty(jobPostings.location),
            workplace: fillEmpty(jobPostings.workplace),
            postedOn: earliestDay(
              jobPostings.postedOn,
              sql`excluded.${sql.identifier(jobPostings.postedOn.name)}`,
            ),
            salaryMin: fillSalary(jobPostings.salaryMin),
            salaryMax: fillSalary(jobPostings.salaryMax),
            salaryCurrency: fillSalary(jobPostings.salaryCurrency),
            // The newest read, to read again later: a reader only gets better
            // (e.g. a mail now sent with its HTML body).
            raw: sql`coalesce(nullif(excluded.${sql.identifier(jobPostings.raw.name)}, ''), ${jobPostings.raw})`,
          },
        })
        .returning({ id: jobPostings.id }),
    ),
  };
}

/** Writes what the admin edits of a posting (404 if missing). */
const savePostingEffect = Effect.fn("postings.savePosting")(function* (
  id: string,
  edit: PostingEdit,
): Effect.fn.Return<void, NotFoundError | DatabaseError | ConfigError, Database> {
  const written = yield* dbQuery(
    (db) =>
      db
        .update(jobPostings)
        .set({ ...edit, updatedAt: new Date() })
        .where(eq(jobPostings.id, id))
        .returning({ id: jobPostings.id }),
    "Could not save job posting.",
  );

  if (written.length === 0) {
    return yield* notFound(id);
  }

  return undefined;
});

/** Sets the status of several postings at once, e.g. dismissing a few. */
const setPostingsStatusEffect = Effect.fn("postings.setPostingsStatus")(function* (
  ids: string[],
  status: JobPosting["status"],
): Effect.fn.Return<void, DatabaseError | ConfigError, Database> {
  if (ids.length === 0) {
    return;
  }

  yield* dbQuery(
    (db) =>
      db
        .update(jobPostings)
        .set({ status, updatedAt: new Date() })
        .where(sql`${jobPostings.id} in (select value from json_each(${JSON.stringify(ids)}))`),
    "Could not update job postings status.",
  );
});

/** Deletes a posting; an application made from it stays and forgets it. */
const deletePostingEffect = Effect.fn("postings.deletePosting")(function* (
  id: string,
): Effect.fn.Return<void, NotFoundError | DatabaseError | ConfigError, Database> {
  const deleted = yield* dbQuery(
    (db) => db.delete(jobPostings).where(eq(jobPostings.id, id)).returning({ id: jobPostings.id }),
    "Could not delete job posting.",
  );

  if (deleted.length === 0) {
    return yield* notFound(id);
  }

  return undefined;
});

/**
 * Dismisses a collector's new postings that its source no longer lists: a
 * job board lists every open job, so a job missing from it was closed.
 * Favourites stay, and so does a posting an application was made from.
 * Answers the ids it dismissed. An empty list closes nothing: a board that
 * suddenly lists no job more likely broke than closed them all.
 */
function dismissClosed(
  db: DatabaseClient,
  collectorId: string,
  openExternalIds: string[],
  now: number,
) {
  const applied = db
    .select({ postingId: applications.postingId })
    .from(applications)
    .where(isNotNull(applications.postingId));

  return db
    .update(jobPostings)
    .set({ status: "dismissed", updatedAt: new Date(now) })
    .where(
      and(
        sql`${openExternalIds.length} > 0`,
        eq(jobPostings.collectorId, collectorId),
        eq(jobPostings.status, "new"),
        sql`${jobPostings.externalId} not in (select value from json_each(${JSON.stringify(openExternalIds)}))`,
        notInArray(jobPostings.id, applied),
      ),
    )
    .returning({ id: jobPostings.id });
}

/** A posting's stored input, for a collector to read again. */
const postingsWithRawEffect = Effect.fn("postings.postingsWithRaw")((
  collectorId: string,
): Effect.Effect<
  { id: string; externalId: string; raw: string }[],
  DatabaseError | ConfigError,
  Database
> => {
  return dbQuery(
    (db) =>
      db
        .select({ id: jobPostings.id, externalId: jobPostings.externalId, raw: jobPostings.raw })
        .from(jobPostings)
        .where(eq(jobPostings.collectorId, collectorId)),
    "Could not load stored collector postings.",
  );
});

/** Writes what a collector read again for multiple postings in a single D1 batch. */
const updateFoundBatchEffect = Effect.fn("postings.updateFoundBatch")((
  items: ReadonlyArray<{ id: string; found: FoundPosting }>,
): Effect.Effect<void, DatabaseError | ConfigError, Database> => {
  if (items.length === 0) {
    return Effect.void;
  }

  const now = new Date();

  return dbQuery(async (db) => {
    const queries = items.map(({ id, found }) =>
      db
        .update(jobPostings)
        .set({
          company: found.company,
          title: found.title,
          location: found.location,
          ...(found.workplace === "" ? {} : { workplace: found.workplace }),
          ...(found.postedOn === ""
            ? {}
            : { postedOn: earliestDay(jobPostings.postedOn, sql`${found.postedOn}`) }),
          ...(found.salaryMin === null && found.salaryMax === null
            ? {}
            : {
                salaryMin: found.salaryMin,
                salaryMax: found.salaryMax,
                salaryCurrency: found.salaryCurrency,
              }),
          updatedAt: now,
        })
        .where(eq(jobPostings.id, id)),
    );
    const [first, ...rest] = queries;
    if (first !== undefined) {
      await db.batch([first, ...rest]);
    }
  }, "Could not update job postings from collector.");
});

export {
  addPostings,
  addPostingsEffect,
  deletePostingEffect,
  dismissClosed,
  findPostingEffect,
  listPostingsEffect,
  newIds,
  postingId,
  postingsWithRawEffect,
  requirePostingEffect,
  savePostingEffect,
  setPostingsStatusEffect,
  updateFoundBatchEffect,
};
