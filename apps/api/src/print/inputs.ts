import { sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { Effect } from "effect";
import {
  applications,
  coverLetters,
  cvEntries,
  cvProfile,
  cvs,
  projects,
  skillGroups,
} from "../../server/db/schema.ts";
import { type Database, dbQuery } from "../effect/db.ts";
import { type ConfigError, DatabaseError } from "../effect/errors.ts";
import { stored } from "../stored/cv.ts";

// What a printed page depends on, as one SQL text: a page check reads it
// before it prints, and stores its result only while it still reads the same.

/** A table's state: how many rows it has, and when one last changed. */
function rows(table: typeof cvEntries | typeof projects | typeof cvProfile): SQL {
  return sql`(select count(*) || ':' || coalesce(max(updated_at), 0) from ${table})`;
}

/** What a CV prints: its own row, and the content it picks from. */
function cvInputs(id: string): SQL {
  return sql`(coalesce((select updated_at from ${cvs} where id = ${id}), 0)
    || '|' || ${rows(cvEntries)} || '|' || ${rows(projects)} || '|' || ${rows(cvProfile)}
    || '|' || (select json_group_array(json_array(id, title, items, position)) from ${skillGroups}))`;
}

/** What a cover letter prints: its own row, the profile, and the role of its application's CV. */
function letterInputs(id: string): SQL {
  return sql`(coalesce((select updated_at from ${coverLetters} where id = ${id}), 0)
    || '|' || ${rows(cvProfile)}
    || '|' || coalesce((select role_cv.role from ${coverLetters} as letter
      join ${applications} as application on application.id = letter.application_id
      join ${cvs} as role_cv on role_cv.id = application.cv_id
      where letter.id = ${id}), ''))`;
}

const readInputsEffect = Effect.fn("print.readInputs")(function* (
  inputs: SQL,
): Effect.fn.Return<string, DatabaseError | ConfigError, Database> {
  const [row] = yield* dbQuery(
    (db) => db.all<{ inputs: string }>(sql`select ${inputs} as inputs`),
    "Could not read what the page prints.",
  ).pipe(stored.pageInputs);

  if (row === undefined) {
    return yield* new DatabaseError({ message: "Could not read what the page prints." });
  }

  return row.inputs;
});

export { cvInputs, letterInputs, readInputsEffect };
