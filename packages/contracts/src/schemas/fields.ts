import { Schema, SchemaTransformation } from "effect";
import { SALARY_CURRENCIES, WORKPLACES } from "../data/postings.ts";
import type { JobTerms } from "../data/postings.ts";

// The building blocks of what the admin sends. Every `message` is written for
// the admin to show.

/** URL slug: lowercase words joined by single hyphens, e.g. "ai-platform". */
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;

/** A string, trimmed. */
function trimmedSchema(message: string) {
  return Schema.String.annotate({ message }).pipe(
    Schema.decodeTo(Schema.String, SchemaTransformation.trim()),
  );
}

/** A string that isn't empty once trimmed. */
function textSchema(message: string) {
  return Schema.String.annotate({ message }).pipe(
    Schema.decodeTo(
      Schema.String.pipe(Schema.check(Schema.isNonEmpty({ message }))),
      SchemaTransformation.trim(),
    ),
  );
}

/** A string matching a pattern. */
function matchingSchema(pattern: RegExp, message: string) {
  return Schema.String.annotate({ message }).pipe(
    Schema.check(Schema.isPattern(pattern, { message })),
  );
}

/** An empty string, or one matching a pattern (e.g. an optional date). */
function emptyOrMatchingSchema(pattern: RegExp, message: string) {
  return Schema.Union([Schema.Literal(""), matchingSchema(pattern, message)]).annotate({
    message,
  });
}

/** A list of strings, trimmed, without empty items. */
function stringListSchema(message: string) {
  return Schema.Array(Schema.String.annotate({ message }))
    .annotate({ message })
    .pipe(
      Schema.decodeTo(
        Schema.mutable(Schema.Array(Schema.String)),
        SchemaTransformation.transform({
          decode: (items) => items.map((item) => item.trim()).filter((item) => item !== ""),
          encode: (items) => items,
        }),
      ),
    );
}

/** A YYYY-MM-DD ISO calendar date string. */
function isoDateSchema(message: string) {
  return matchingSchema(ISO_DATE_PATTERN, message);
}

/** The id of something new, or of something saved under its address. */
const SlugSchema = matchingSchema(
  SLUG_PATTERN,
  "That is no valid id: use lowercase letters, digits and hyphens.",
);

/** A list whose type is mutable, as the shared interfaces declare theirs. */
function listOf<S extends Schema.Constraint>(item: S) {
  return Schema.mutable(Schema.Array(item));
}

const SALARY_MAX = 100_000_000;

/** A yearly salary, in whole units of its currency. */
const salarySchema = Schema.Int.annotate({ message: "A salary is a whole number." }).pipe(
  Schema.check(
    Schema.isGreaterThanOrEqualTo(0, { message: "A salary isn't negative." }),
    Schema.isLessThanOrEqualTo(SALARY_MAX, { message: "That salary is too large." }),
  ),
);

/** The workplace and salary fields postings and applications share. */
function jobTermsFields(message: string) {
  return {
    workplace: Schema.Literals(["", ...WORKPLACES]).annotate({ message }),
    salaryMin: Schema.NullOr(salarySchema),
    salaryMax: Schema.NullOr(salarySchema),
    salaryCurrency: Schema.Literals(["", ...SALARY_CURRENCIES]).annotate({ message }),
  };
}

/** The check that goes with them: the salary's lower end isn't above its upper one. */
const salaryInOrderCheck = Schema.makeFilter<Pick<JobTerms, "salaryMin" | "salaryMax">>(
  (terms) =>
    terms.salaryMin === null || terms.salaryMax === null || terms.salaryMin <= terms.salaryMax,
  { message: "The salary's lower end is above its upper one." },
);

export {
  ISO_DATE_PATTERN,
  SALARY_MAX,
  SLUG_PATTERN,
  SlugSchema,
  emptyOrMatchingSchema,
  isoDateSchema,
  jobTermsFields,
  listOf,
  matchingSchema,
  salaryInOrderCheck,
  salarySchema,
  stringListSchema,
  textSchema,
  trimmedSchema,
};
