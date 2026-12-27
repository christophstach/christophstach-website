import { Schema } from "effect";
import { APPLICATION_SOURCES, APPLICATION_STATUSES } from "../data/applications.ts";
import { BOARD_NAME } from "../data/ats-board.ts";
import { COMPANY_FIELDS, COMPANY_FUNDINGS } from "../data/companies.ts";
import { COVER_LETTER_LANGUAGES } from "../data/cover-letter-wording.ts";
import { CvLayoutSchema } from "../data/cv-print-layout.ts";
import { ATS_PROVIDERS, COLLECTOR_TYPES, POSTING_STATUSES } from "../data/postings.ts";
import {
  ISO_DATE_PATTERN,
  emptyOrMatchingSchema,
  isoDateSchema,
  jobTermsFields,
  matchingSchema,
  salaryInOrderCheck,
  stringListSchema,
  textSchema,
  trimmedSchema,
} from "./fields.ts";

// What the admin's writes send. The rules here say what one body may hold; what
// needs another row (an id that is taken, a CV's picks) is the API's to check.

// ── CV content ───────────────────────────────────────────────────────────────

// Bullet and skill group ids, e.g. "agent-platform" or "backend_api".
const KEY = /^[a-z0-9][a-z0-9_-]*$/u;
const MONTH = /^\d{4}-(?:0[1-9]|1[0-2])$/u;

const NOT_ENTRY = "Not a CV entry.";
const NEEDS_TITLE = "An entry needs a title and an organization.";
const DATES = 'Dates are months like "2023-10"; an empty end means ongoing.';
const BULLET = "Every bullet needs an id and some text.";
const LINK = "Every link needs a text and an address.";

const BulletSchema = Schema.Struct({
  id: matchingSchema(KEY, BULLET),
  text: textSchema(BULLET),
}).annotate({ message: BULLET });

const TimelineLinkSchema = Schema.Struct({
  text: textSchema(LINK),
  href: textSchema(LINK),
}).annotate({ message: LINK });

// Keys in the order the checks report problems.
const EntryBodySchema = Schema.Struct({
  section: Schema.Literals(["experience", "education"]).annotate({
    message: "Section must be experience or education.",
  }),
  title: textSchema(NEEDS_TITLE),
  organization: textSchema(NEEDS_TITLE),
  from: matchingSchema(MONTH, DATES),
  to: emptyOrMatchingSchema(MONTH, DATES),
  location: trimmedSchema(NOT_ENTRY),
  tech: stringListSchema(NOT_ENTRY),
  // A tab opened before names existed sends none: it falls back to the organization.
  name: Schema.optionalKey(textSchema("An entry needs a name.")),
  note: Schema.optionalKey(trimmedSchema(NOT_ENTRY)),
  bullets: Schema.mutable(Schema.Array(BulletSchema)).annotate({
    message: "Bullets must be a list.",
  }),
  links: Schema.mutable(Schema.Array(TimelineLinkSchema)).annotate({
    message: "Links must be a list.",
  }),
})
  .annotate({ message: NOT_ENTRY })
  .pipe(
    Schema.check(
      Schema.makeFilter((entry) => entry.to === "" || entry.to >= entry.from, {
        message: "An entry can't end before it starts.",
      }),
    ),
  );

const SKILL_GROUP = "Every skill group needs an id and a title.";

const SkillGroupBodySchema = Schema.Struct({
  label: matchingSchema(KEY, SKILL_GROUP),
  title: textSchema(SKILL_GROUP),
  name: Schema.optionalKey(textSchema("Every skill group needs a name.")),
  note: Schema.optionalKey(trimmedSchema(SKILL_GROUP)),
  items: stringListSchema("Skills must be a list."),
}).annotate({ message: SKILL_GROUP });

const SkillGroupsBodySchema = Schema.mutable(Schema.Array(SkillGroupBodySchema)).annotate({
  message: "Skill groups must be a list.",
});

const NOT_PROFILE = "Not a profile.";
const PROFILE_LINK = "Every link needs a label and an address.";

const ProfileLinkSchema = Schema.Struct({
  label: textSchema(PROFILE_LINK),
  href: textSchema(PROFILE_LINK),
}).annotate({ message: PROFILE_LINK });

const ProfileBodySchema = Schema.Struct({
  name: textSchema("The profile needs a name."),
  role: trimmedSchema(NOT_PROFILE),
  location: trimmedSchema(NOT_PROFILE),
  email: trimmedSchema(NOT_PROFILE),
  phone: trimmedSchema(NOT_PROFILE),
  links: Schema.mutable(Schema.Array(ProfileLinkSchema)).annotate({
    message: "Links must be a list.",
  }),
}).annotate({ message: NOT_PROFILE });

const NOT_PROJECT = "Not a project.";

const ProjectBodySchema = Schema.Struct({
  // A tab opened before names existed sends none: it falls back to the title.
  name: Schema.optionalKey(textSchema(NOT_PROJECT)),
  note: Schema.optionalKey(trimmedSchema(NOT_PROJECT)),
  title: textSchema(NOT_PROJECT),
  description: trimmedSchema(NOT_PROJECT),
  tech: stringListSchema(NOT_PROJECT),
  url: trimmedSchema(NOT_PROJECT),
}).annotate({ message: NOT_PROJECT });

// ── CVs and cover letters ────────────────────────────────────────────────────

const NOT_CV = "Not a CV.";

const IdsSchema = Schema.mutable(
  Schema.Array(Schema.String.annotate({ message: NOT_CV })),
).annotate({ message: NOT_CV });

const PickSchema = Schema.Struct({
  id: Schema.String.annotate({ message: NOT_CV }),
  bullets: IdsSchema,
}).annotate({ message: NOT_CV });

const PicksSchema = Schema.mutable(Schema.Array(PickSchema)).annotate({ message: NOT_CV });

const CvBodySchema = Schema.Struct({
  label: textSchema(NOT_CV),
  note: Schema.optionalKey(trimmedSchema(NOT_CV)),
  role: trimmedSchema(NOT_CV),
  summary: trimmedSchema(NOT_CV),
  coreTechnologies: Schema.optionalKey(stringListSchema(NOT_CV)),
  experience: PicksSchema,
  education: PicksSchema,
  projects: IdsSchema,
  skills: IdsSchema,
  layout: Schema.optionalKey(CvLayoutSchema),
}).annotate({ message: NOT_CV });

const NOT_LETTER = "Not a cover letter.";

const CoverLetterBodySchema = Schema.Struct({
  label: textSchema(NOT_LETTER),
  note: trimmedSchema(NOT_LETTER),
  applicationId: textSchema("A cover letter needs an application."),
  recipient: trimmedSchema(NOT_LETTER),
  language: Schema.Literals(COVER_LETTER_LANGUAGES).annotate({ message: NOT_LETTER }),
  letterDate: emptyOrMatchingSchema(ISO_DATE_PATTERN, NOT_LETTER),
  subject: trimmedSchema(NOT_LETTER),
  salutation: trimmedSchema(NOT_LETTER),
  body: trimmedSchema(NOT_LETTER),
  closing: trimmedSchema(NOT_LETTER),
}).annotate({ message: NOT_LETTER });

// ── Applications ─────────────────────────────────────────────────────────────

const NOT_APPLICATION = "Not an application.";

const ContactSchema = Schema.Struct({
  id: textSchema(NOT_APPLICATION),
  name: trimmedSchema(NOT_APPLICATION),
  role: trimmedSchema(NOT_APPLICATION),
  email: trimmedSchema(NOT_APPLICATION),
  phone: trimmedSchema(NOT_APPLICATION),
}).annotate({ message: NOT_APPLICATION });

const EventSchema = Schema.Struct({
  id: textSchema(NOT_APPLICATION),
  date: isoDateSchema("Every history entry needs a date."),
  text: textSchema("Every history entry needs a text."),
}).annotate({ message: NOT_APPLICATION });

const ApplicationBodySchema = Schema.Struct({
  company: textSchema("The company can't be empty."),
  jobTitle: trimmedSchema(NOT_APPLICATION),
  jobUrl: trimmedSchema(NOT_APPLICATION),
  jobDescription: trimmedSchema(NOT_APPLICATION),
  location: trimmedSchema(NOT_APPLICATION),
  ...jobTermsFields(NOT_APPLICATION),
  source: Schema.Literals(APPLICATION_SOURCES).annotate({ message: NOT_APPLICATION }),
  status: Schema.Literals(APPLICATION_STATUSES).annotate({ message: NOT_APPLICATION }),
  cvId: trimmedSchema(NOT_APPLICATION),
  appliedOn: emptyOrMatchingSchema(ISO_DATE_PATTERN, NOT_APPLICATION),
  nextStep: trimmedSchema(NOT_APPLICATION),
  nextStepOn: emptyOrMatchingSchema(ISO_DATE_PATTERN, NOT_APPLICATION),
  contacts: Schema.mutable(Schema.Array(ContactSchema)).annotate({ message: NOT_APPLICATION }),
  events: Schema.mutable(Schema.Array(EventSchema)).annotate({ message: NOT_APPLICATION }),
  note: trimmedSchema(NOT_APPLICATION),
})
  .annotate({ message: NOT_APPLICATION })
  .pipe(Schema.check(salaryInOrderCheck));

const SettleNextStepSchema = Schema.Struct({
  action: Schema.Literals(["done", "later"]).annotate({
    message: "Not a next-step action.",
  }),
  today: isoDateSchema("Not a day."),
}).annotate({ message: "Not a next-step action." });

// ── Companies, postings and collectors ───────────────────────────────────────

const NOT_COMPANY = "Not a company.";

const CompanyNameSchema = textSchema("The company needs a name.");

const CompanyBodySchema = Schema.Struct({
  name: CompanyNameSchema,
  field: Schema.Literals(["", ...COMPANY_FIELDS]).annotate({ message: NOT_COMPANY }),
  headquarters: emptyOrMatchingSchema(
    /^[A-Z]{2}$/u,
    "The headquarters is a two-letter country code.",
  ),
  funding: Schema.Literals(["", ...COMPANY_FUNDINGS]).annotate({ message: NOT_COMPANY }),
  website: emptyOrMatchingSchema(
    /^https?:\/\/\S+$/u,
    "The website is an address starting with https://.",
  ),
  note: trimmedSchema(NOT_COMPANY),
}).annotate({ message: NOT_COMPANY });

const NOT_BOARD = "Not a job board.";

/** A board as the admin stores and sends it (Effect v4 Schema). */
const AtsBoardSchema = Schema.Struct({
  provider: Schema.Literals(ATS_PROVIDERS).annotate({ message: "Pick the board's provider." }),
  board: matchingSchema(BOARD_NAME, "The board's name is letters, digits, dots and hyphens."),
  company: textSchema("The board needs the company's name."),
  titleIncludes: stringListSchema(NOT_BOARD),
  titleExcludes: stringListSchema(NOT_BOARD),
  locations: stringListSchema(NOT_BOARD),
}).annotate({ message: NOT_BOARD });

const NOT_POSTING = "Not a posting.";

const PostingUrlSchema = textSchema("Paste the job's address.");
const JobSearchNotesSchema = trimmedSchema("Notes are text.");

const PostingEditSchema = Schema.Struct({
  company: trimmedSchema(NOT_POSTING),
  title: trimmedSchema(NOT_POSTING),
  location: trimmedSchema(NOT_POSTING),
  description: trimmedSchema(NOT_POSTING),
  postedOn: emptyOrMatchingSchema(ISO_DATE_PATTERN, NOT_POSTING),
  ...jobTermsFields(NOT_POSTING),
  status: Schema.Literals(POSTING_STATUSES).annotate({ message: NOT_POSTING }),
})
  .annotate({ message: NOT_POSTING })
  .pipe(Schema.check(salaryInOrderCheck));

const PostingStatusSchema = Schema.Struct({
  ids: Schema.mutable(
    Schema.Array(Schema.String.annotate({ message: NOT_POSTING })).annotate({
      message: NOT_POSTING,
    }),
  ),
  status: Schema.Literals(POSTING_STATUSES).annotate({ message: NOT_POSTING }),
}).annotate({ message: NOT_POSTING });

const CollectorBodySchema = Schema.Struct({
  type: Schema.Literals(COLLECTOR_TYPES).annotate({ message: "Pick a collector type." }),
  label: textSchema("The collector needs a name."),
  board: Schema.optionalKey(AtsBoardSchema),
});

const CollectorChangeSchema = Schema.Struct({
  label: textSchema("The collector needs a name."),
  active: Schema.Boolean.annotate({ message: "Active is yes or no." }),
  board: Schema.optionalKey(AtsBoardSchema),
});

export {
  ApplicationBodySchema,
  AtsBoardSchema,
  CollectorBodySchema,
  CollectorChangeSchema,
  CompanyBodySchema,
  CompanyNameSchema,
  CoverLetterBodySchema,
  CvBodySchema,
  EntryBodySchema,
  JobSearchNotesSchema,
  PostingEditSchema,
  PostingStatusSchema,
  PostingUrlSchema,
  ProfileBodySchema,
  ProjectBodySchema,
  SettleNextStepSchema,
  SkillGroupsBodySchema,
};
