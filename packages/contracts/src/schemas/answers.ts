import { Schema } from "effect";
import { AdminUserSchema } from "../data/admin-user.ts";
import { APPLICATION_SOURCES, APPLICATION_STATUSES } from "../data/applications.ts";
import { COMPANY_FIELDS, COMPANY_FUNDINGS } from "../data/companies.ts";
import { COVER_LETTER_LANGUAGES } from "../data/cover-letter-wording.ts";
import { CvLayoutSchema } from "../data/cv-print-layout.ts";
import {
  ATS_PROVIDERS,
  COLLECTOR_TYPES,
  POSTING_SOURCES,
  POSTING_STATUSES,
  SALARY_CURRENCIES,
  WORKPLACES,
} from "../data/postings.ts";
import { CvHomeSchema, ProjectSchema, SkillGroupSchema } from "../data/public-api.ts";
import { PrintedCvSchema, PrintedLetterSchema, ProfileSchema } from "../data/sent-copy.ts";
import { listOf } from "./fields.ts";

// What the API answers. These say what the pages rely on, not the rules for
// writing: a row stored under an older rule still reads.

const StringsSchema = listOf(Schema.String);
const LabelledSchema = Schema.Struct({ id: Schema.String, label: Schema.String });
/** How full each page of a PDF is, 0 to 1; empty without a check on this build. */
const PageFillsSchema = listOf(Schema.Finite);

const EntryRecordSchema = Schema.Struct({
  id: Schema.String,
  section: Schema.Literals(["experience", "education"]),
  name: Schema.String,
  note: Schema.String,
  title: Schema.String,
  organization: Schema.String,
  location: Schema.String,
  from: Schema.String,
  to: Schema.String,
  tech: StringsSchema,
  bullets: listOf(Schema.Struct({ id: Schema.String, text: Schema.String })),
  links: listOf(Schema.Struct({ text: Schema.String, href: Schema.String })),
});

const SkillGroupRecordSchema = Schema.Struct({
  ...SkillGroupSchema.fields,
  name: Schema.String,
  note: Schema.String,
});

const ProjectRecordSchema = Schema.Struct({
  ...ProjectSchema.fields,
  name: Schema.String,
  note: Schema.String,
});

const EntryPickSchema = Schema.Struct({ id: Schema.String, bullets: StringsSchema });

const CvSchema = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  note: Schema.String,
  role: Schema.String,
  summary: Schema.String,
  coreTechnologies: StringsSchema,
  experience: listOf(EntryPickSchema),
  education: listOf(EntryPickSchema),
  projects: StringsSchema,
  skills: StringsSchema,
  layout: CvLayoutSchema,
});

/** Every CV, and the two that hold a public role ("" while none does). */
const CvListSchema = Schema.Struct({
  cvs: listOf(
    Schema.Struct({ ...CvSchema.fields, updatedAt: Schema.String, pageFills: PageFillsSchema }),
  ),
  primaryId: Schema.String,
  websiteId: Schema.String,
});

const ContentSchema = Schema.Struct({
  entries: listOf(EntryRecordSchema),
  skills: listOf(SkillGroupRecordSchema),
});

const CoverLetterRecordSchema = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  note: Schema.String,
  applicationId: Schema.String,
  recipient: Schema.String,
  language: Schema.Literals(COVER_LETTER_LANGUAGES),
  letterDate: Schema.String,
  subject: Schema.String,
  salutation: Schema.String,
  body: Schema.String,
  closing: Schema.String,
  pageFills: PageFillsSchema,
  application: Schema.Struct({ company: Schema.String, jobTitle: Schema.String }),
});

const jobTerms = {
  workplace: Schema.Literals(["", ...WORKPLACES]),
  salaryMin: Schema.NullOr(Schema.Finite),
  salaryMax: Schema.NullOr(Schema.Finite),
  salaryCurrency: Schema.Literals(["", ...SALARY_CURRENCIES]),
};

const ApplicationRecordSchema = Schema.Struct({
  id: Schema.String,
  company: Schema.String,
  jobTitle: Schema.String,
  jobUrl: Schema.String,
  jobDescription: Schema.String,
  location: Schema.String,
  ...jobTerms,
  source: Schema.Literals(APPLICATION_SOURCES),
  status: Schema.Literals(APPLICATION_STATUSES),
  cvId: Schema.String,
  appliedOn: Schema.String,
  nextStep: Schema.String,
  nextStepOn: Schema.String,
  contacts: listOf(
    Schema.Struct({
      id: Schema.String,
      name: Schema.String,
      role: Schema.String,
      email: Schema.String,
      phone: Schema.String,
    }),
  ),
  events: listOf(Schema.Struct({ id: Schema.String, date: Schema.String, text: Schema.String })),
  note: Schema.String,
  letter: Schema.NullOr(LabelledSchema),
  postingId: Schema.String,
  sent: Schema.NullOr(
    Schema.Struct({
      sentAt: Schema.String,
      hasCv: Schema.Boolean,
      letters: listOf(LabelledSchema),
    }),
  ),
  updatedAt: Schema.String,
});

const PostingRecordSchema = Schema.Struct({
  id: Schema.String,
  collectorId: Schema.String,
  source: Schema.Literals(POSTING_SOURCES),
  externalId: Schema.String,
  url: Schema.String,
  company: Schema.String,
  title: Schema.String,
  location: Schema.String,
  description: Schema.String,
  adTextUrl: Schema.String,
  adTextCheckedAt: Schema.String,
  postedOn: Schema.String,
  ...jobTerms,
  status: Schema.Literals(POSTING_STATUSES),
  score: Schema.NullOr(
    Schema.Struct({
      score: Schema.Finite,
      reasons: StringsSchema,
      concerns: StringsSchema,
      cvId: Schema.String,
      model: Schema.String,
      scoredAt: Schema.String,
    }),
  ),
  applicationId: Schema.String,
  applicationStatus: Schema.Literals(["", ...APPLICATION_STATUSES]),
  createdAt: Schema.String,
});

/** A collector, never with its secret. */
const CollectorRecordSchema = Schema.Struct({
  id: Schema.String,
  type: Schema.Literals(COLLECTOR_TYPES),
  label: Schema.String,
  active: Schema.Boolean,
  lastRunAt: Schema.String,
  lastFound: Schema.Finite,
  lastAdded: Schema.Finite,
  lastError: Schema.String,
  postings: Schema.Finite,
  board: Schema.NullOr(
    Schema.Struct({
      provider: Schema.Literals(ATS_PROVIDERS),
      board: Schema.String,
      company: Schema.String,
      titleIncludes: StringsSchema,
      titleExcludes: StringsSchema,
      locations: StringsSchema,
    }),
  ),
});

const CompanyRecordSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  field: Schema.Literals(["", ...COMPANY_FIELDS]),
  headquarters: Schema.String,
  funding: Schema.Literals(["", ...COMPANY_FUNDINGS]),
  website: Schema.String,
  note: Schema.String,
  batch: Schema.String,
  sources: listOf(
    Schema.Struct({
      kind: Schema.Literals(["yc", "wikidata", "ad"]),
      url: Schema.String,
      text: Schema.String,
    }),
  ),
  checkedAt: Schema.String,
  updatedAt: Schema.String,
});

const JobSearchSchema = Schema.Struct({
  notes: Schema.String,
  /** ISO timestamp; empty while nothing was written. */
  updatedAt: Schema.String,
  /** The model that scores against it. */
  model: Schema.String,
});

/** What the home page's numbers and skills are made of. */
const HomeSummarySchema = Schema.Struct({
  experience: CvHomeSchema.fields.experience,
  degreeCount: Schema.Finite,
  skillGroups: listOf(SkillGroupSchema),
});

// ── What a write or a run answers ────────────────────────────────────────────

const CreatedIdSchema = Schema.Struct({ id: Schema.String });

/** A collector's secret, shown once; "" for one the admin runs itself. */
const CollectorSecretSchema = Schema.Struct({ secret: Schema.String });

const PagesSchema = listOf(Schema.Struct({ fill: Schema.Finite }));

const CollectorRunSchema = Schema.Struct({
  found: Schema.Finite,
  added: Schema.Finite,
  closed: Schema.Finite,
});

const ScoreRunSchema = Schema.Struct({
  model: Schema.String,
  scored: StringsSchema,
  error: Schema.String,
  left: Schema.Finite,
});

const FailuresSchema = listOf(Schema.Struct({ name: Schema.String, error: Schema.String }));

/** The scheduled job's report, in the log only: names, codes and counts. */
const PageCheckRunSchema = Schema.Struct({
  collectors: Schema.Struct({
    ran: StringsSchema,
    failed: FailuresSchema,
    left: StringsSchema,
  }),
  companies: Schema.Struct({
    checked: StringsSchema,
    left: Schema.Finite,
    failed: StringsSchema,
  }),
  texts: Schema.Struct({
    checked: Schema.Finite,
    filled: StringsSchema,
    left: Schema.Finite,
  }),
  scores: ScoreRunSchema,
  checked: StringsSchema,
  skipped: StringsSchema,
  failed: FailuresSchema,
  left: StringsSchema,
  trouble: listOf(
    Schema.Struct({
      kind: Schema.String,
      status: Schema.String,
      error: Schema.String,
      count: Schema.Finite,
    }),
  ),
});

export {
  AdminUserSchema,
  ApplicationRecordSchema,
  CollectorRecordSchema,
  CollectorRunSchema,
  CollectorSecretSchema,
  CompanyRecordSchema,
  ContentSchema,
  CoverLetterRecordSchema,
  CreatedIdSchema,
  CvListSchema,
  EntryRecordSchema,
  HomeSummarySchema,
  JobSearchSchema,
  PageCheckRunSchema,
  PagesSchema,
  PostingRecordSchema,
  PrintedCvSchema,
  PrintedLetterSchema,
  ProfileSchema,
  ProjectRecordSchema,
  ScoreRunSchema,
  SkillGroupRecordSchema,
};
