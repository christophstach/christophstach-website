import { expect, it } from "vitest";
import { databaseFailureCode } from "../src/effect/db.ts";

const wrapped = (message: string) =>
  new Error("Failed query: select * from cvs\nparams: private-value", {
    cause: new Error("D1_ERROR", { cause: new Error(message) }),
  });

it.each([
  ["no such table: cvs: SQLITE_ERROR (private-value)", "SQLITE_ERROR"],
  ["D1 DB is overloaded. private-value", "overloaded"],
  ["Network connection lost.", "connection"],
  ["D1 DB storage operation exceeded timeout which caused object to be reset.", "timeout"],
  ["database is locked", "locked"],
  ["private-value", "other"],
])("names a failed query's cause by a code alone: %s", (message, code) => {
  expect(databaseFailureCode(wrapped(message))).toBe(code);
});
