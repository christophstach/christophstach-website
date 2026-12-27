import { expect, it } from "vitest";
import type { ApplicationRecord } from "../src/data/applications.ts";
import type { CompanyRecord } from "../src/data/companies.ts";
import type { CoverLetterRecord, PrintedCoverLetter } from "../src/data/cover-letters.ts";
import type { EntryRecord, Profile, SkillGroupRecord } from "../src/data/cv.ts";
import type { Cv } from "../src/data/cvs.ts";
import type { Collector, JobPostingRecord, PostingEdit } from "../src/data/postings.ts";
import type { PrintedCv } from "../src/data/printed-cv.ts";
import type { ProjectRecord } from "../src/data/projects.ts";
import type * as answers from "../src/schemas/answers.ts";
import type * as bodies from "../src/schemas/bodies.ts";

/** True where each type can stand in for the other. */
type Same<One, Other> = [One] extends [Other] ? ([Other] extends [One] ? true : false) : false;

// The pages and the services go on using the interfaces in src/data; the schemas
// have to say the same. A field added to only one of them stops the typecheck.
const same: {
  entry: Same<typeof answers.EntryRecordSchema.Type, EntryRecord>;
  skillGroup: Same<typeof answers.SkillGroupRecordSchema.Type, SkillGroupRecord>;
  project: Same<typeof answers.ProjectRecordSchema.Type, ProjectRecord>;
  profile: Same<typeof answers.ProfileSchema.Type, Profile>;
  cv: Same<
    typeof answers.CvListSchema.Type.cvs,
    (Cv & { updatedAt: string; pageFills: number[] })[]
  >;
  application: Same<typeof answers.ApplicationRecordSchema.Type, ApplicationRecord>;
  letter: Same<typeof answers.CoverLetterRecordSchema.Type, CoverLetterRecord>;
  posting: Same<typeof answers.PostingRecordSchema.Type, JobPostingRecord>;
  postingEdit: Same<typeof bodies.PostingEditSchema.Type, PostingEdit>;
  collector: Same<typeof answers.CollectorRecordSchema.Type, Collector>;
  company: Same<typeof answers.CompanyRecordSchema.Type, CompanyRecord>;
  printedCv: Same<typeof answers.PrintedCvSchema.Type, PrintedCv>;
  printedLetter: Same<typeof answers.PrintedLetterSchema.Type, PrintedCoverLetter>;
} = {
  entry: true,
  skillGroup: true,
  project: true,
  profile: true,
  cv: true,
  application: true,
  letter: true,
  posting: true,
  postingEdit: true,
  collector: true,
  company: true,
  printedCv: true,
  printedLetter: true,
};

it("keeps the schemas and the shared interfaces alike", () => {
  expect(Object.values(same).every(Boolean)).toBe(true);
});
