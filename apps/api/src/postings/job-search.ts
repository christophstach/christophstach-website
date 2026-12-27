import { Effect } from "effect";
import { jobSearch } from "../../server/db/schema.ts";
import { type Database, dbQuery } from "../effect/db.ts";
import type { ConfigError, DatabaseError } from "../effect/errors.ts";

// What the admin is looking for, in its own words: one row, the scoring
// model's brief beside the CV (../enrichment/posting-score.ts).

interface JobSearch {
  notes: string;
  /** ISO timestamp; empty while nothing was written. A score older than it is stale. */
  updatedAt: string;
}

const loadJobSearchEffect = Effect.fn("jobSearch.loadJobSearch")(function* (): Effect.fn.Return<
  JobSearch,
  DatabaseError | ConfigError,
  Database
> {
  const [row] = yield* dbQuery(
    (db) => db.select().from(jobSearch),
    "Could not load job search notes.",
  );

  return row === undefined
    ? { notes: "", updatedAt: "" }
    : { notes: row.notes, updatedAt: row.updatedAt.toISOString() };
});

const saveJobSearchEffect = Effect.fn("jobSearch.saveJobSearch")((
  notes: string,
): Effect.Effect<void, DatabaseError | ConfigError, Database> => {
  return dbQuery(
    (db) =>
      db
        .insert(jobSearch)
        .values({ id: 1, notes })
        .onConflictDoUpdate({ target: jobSearch.id, set: { notes, updatedAt: new Date() } }),
    "Could not save job search notes.",
  ).pipe(Effect.asVoid);
});

export { loadJobSearchEffect, saveJobSearchEffect };
export type { JobSearch };
