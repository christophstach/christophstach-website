import { createSelectSchema } from "drizzle-orm/effect-schema";
import { Schema } from "effect";
import { SentCopySchema } from "@christophstach/contracts/data/sent-copy";
import { ApplicationBodySchema } from "@christophstach/contracts/schemas/bodies";
import { applications, companies, coverLetters, jobPostings } from "../../server/db/schema.ts";
import { PageFillsSchema, validateStored } from "./validate.ts";

const letter = createSelectSchema(coverLetters, { pageFills: PageFillsSchema });
const scoreLines = Schema.Array(Schema.NonEmptyString).check(Schema.isMaxLength(3));
const sent = Schema.NullOr(SentCopySchema);
const application = createSelectSchema(applications, {
  contacts: ApplicationBodySchema.fields.contacts,
  events: ApplicationBodySchema.fields.events,
  sent,
});
const company = createSelectSchema(companies, {
  sources: Schema.Array(
    Schema.Struct({
      kind: Schema.Literals(["yc", "wikidata", "ad"]),
      url: Schema.String,
      text: Schema.String,
    }),
  ),
});
const posting = createSelectSchema(jobPostings, {
  score: Schema.NullOr(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 100 }))),
  scoreReasons: scoreLines,
  scoreConcerns: scoreLines,
});

/** Applications with their letters and frozen copies, companies and postings. */
export const stored = {
  letters: validateStored(Schema.Array(letter)),
  letterList: validateStored(
    Schema.Array(Schema.Struct({ letter, company: Schema.String, jobTitle: Schema.String })),
  ),
  applications: validateStored(Schema.Array(application)),
  sentCopies: validateStored(Schema.Array(Schema.Struct({ sent }))),
  companies: validateStored(Schema.Array(company)),
  postings: validateStored(Schema.Array(posting)),
};
