import { createSelectSchema } from "drizzle-orm/effect-schema";
import { Schema } from "effect";
import { CvLayoutSchema } from "@christophstach/contracts/data/cv-print-layout";
import { EntryBodySchema, ProfileBodySchema } from "@christophstach/contracts/schemas/bodies";
import {
  cvEntries,
  cvEntryPicks,
  cvProfile,
  cvs,
  projects,
  skillGroups,
} from "../../server/db/schema.ts";
import { PageFillsSchema, validateStored } from "./validate.ts";

const strings = Schema.Array(Schema.String);
const ids = Schema.Array(Schema.NonEmptyString);
const layout = Schema.Struct({
  spacing: Schema.optionalKey(CvLayoutSchema.fields.spacing),
  margin: Schema.optionalKey(CvLayoutSchema.fields.margin),
  textSize: Schema.optionalKey(CvLayoutSchema.fields.textSize),
});
const pick = createSelectSchema(cvEntryPicks, { bullets: ids });
const cv = Schema.Struct({
  ...createSelectSchema(cvs, {
    projects: ids,
    skills: ids,
    layout,
    coreTechnologies: strings,
    pageFills: PageFillsSchema,
  }).fields,
  entries: Schema.Array(pick),
});
const entry = createSelectSchema(cvEntries, {
  tech: strings,
  bullets: EntryBodySchema.fields.bullets,
  links: EntryBodySchema.fields.links,
});

/** CVs, what they pick from, and what a page check reads. */
export const stored = {
  cv: validateStored(Schema.UndefinedOr(cv)),
  cvs: validateStored(Schema.Array(cv)),
  entries: validateStored(Schema.Array(entry)),
  profiles: validateStored(
    Schema.Array(createSelectSchema(cvProfile, { links: ProfileBodySchema.fields.links })),
  ),
  skills: validateStored(Schema.Array(createSelectSchema(skillGroups, { items: strings }))),
  homeSkills: validateStored(
    Schema.Array(Schema.Struct({ id: Schema.String, title: Schema.String, items: strings })),
  ),
  projects: validateStored(Schema.Array(createSelectSchema(projects, { tech: strings }))),
  pageInputs: validateStored(Schema.Array(Schema.Struct({ inputs: Schema.String }))),
  dates: validateStored(Schema.Array(Schema.Struct({ updatedAt: Schema.NullOr(Schema.Date) }))),
};
