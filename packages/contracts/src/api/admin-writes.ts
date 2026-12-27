import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import { CvLayoutSchema } from "../data/cv-print-layout.ts";
import {
  BROWSER_WRITE,
  BadRequestError,
  ConflictError,
  InternalError,
  NotFoundError,
  UnavailableError,
  UpstreamError,
} from "../errors.ts";
import {
  CollectorRunSchema,
  CollectorSecretSchema,
  CreatedIdSchema,
  EntryRecordSchema,
  PagesSchema,
  ProfileSchema,
  ProjectRecordSchema,
  ScoreRunSchema,
  SkillGroupRecordSchema,
} from "../schemas/answers.ts";
import {
  ApplicationBodySchema,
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
} from "../schemas/bodies.ts";
import { SlugSchema, listOf } from "../schemas/fields.ts";
import { AdminSession, CallerOf } from "./shared.ts";

const id = { id: Schema.String };
/** The id of something saved: one that couldn't exist is a 400, not a 404. */
const saved = { id: SlugSchema };
/** Whether the id has to be free (else 409) or has to be there (else 404). */
const saving = { create: Schema.Boolean };

const WRITE = [
  BadRequestError,
  NotFoundError,
  ConflictError,
  InternalError,
  ...BROWSER_WRITE,
] as const;
/** It also renews public pages, and the purge may fail after the write went through. */
const PUBLISH = [...WRITE, UpstreamError] as const;
/** It also asks another service. */
const FETCH = [...WRITE, UpstreamError] as const;
/** It also runs Chrome, which may be busy. */
const PRINT = [...WRITE, UnavailableError] as const;

/** What the admin changes, page checks included: none of these is ever repeated on its own. */
class AdminWrites extends HttpApiGroup.make("adminWrites")
  .add(
    HttpApiEndpoint.put("saveEntry", "/api/admin/entries/:id", {
      params: saved,
      query: saving,
      payload: EntryBodySchema,
      success: EntryRecordSchema,
      error: PUBLISH,
    }),
    HttpApiEndpoint.delete("deleteEntry", "/api/admin/entries/:id", {
      params: id,
      error: PUBLISH,
    }),
    /** The full, ordered list; what it leaves out is deleted. */
    HttpApiEndpoint.put("saveSkillGroups", "/api/admin/skill-groups", {
      payload: SkillGroupsBodySchema,
      success: listOf(SkillGroupRecordSchema),
      error: PUBLISH,
    }),
    HttpApiEndpoint.put("saveProfile", "/api/admin/profile", {
      payload: ProfileBodySchema,
      success: ProfileSchema,
      error: PUBLISH,
    }),
    HttpApiEndpoint.put("saveProject", "/api/admin/projects/:id", {
      params: saved,
      query: saving,
      payload: ProjectBodySchema,
      success: ProjectRecordSchema,
      error: PUBLISH,
    }),
    HttpApiEndpoint.delete("deleteProject", "/api/admin/projects/:id", {
      params: id,
      error: PUBLISH,
    }),
    HttpApiEndpoint.put("saveCv", "/api/admin/cvs/:id", {
      params: saved,
      query: saving,
      payload: CvBodySchema,
      error: PUBLISH,
    }),
    HttpApiEndpoint.delete("deleteCv", "/api/admin/cvs/:id", {
      params: id,
      error: WRITE,
    }),
    /** Gives a CV the primary role (the PDF) or the website role (/curriculum). */
    HttpApiEndpoint.post("markCv", "/api/admin/cvs/:id/role", {
      params: id,
      payload: Schema.Struct({ role: Schema.Literals(["primary", "website"]) }),
      error: PUBLISH,
    }),
    /** Runs Chrome. A trial layout is measured, never stored. */
    HttpApiEndpoint.post("checkCvPages", "/api/admin/cvs/:id/page-check", {
      params: id,
      payload: Schema.Struct({ trial: Schema.optionalKey(CvLayoutSchema) }),
      success: Schema.Struct({ pages: PagesSchema, trial: Schema.Boolean }),
      error: PRINT,
    }),
    HttpApiEndpoint.put("saveLetter", "/api/admin/cover-letters/:id", {
      params: saved,
      query: saving,
      payload: CoverLetterBodySchema,
      error: WRITE,
    }),
    HttpApiEndpoint.delete("deleteLetter", "/api/admin/cover-letters/:id", {
      params: id,
      error: WRITE,
    }),
    /** Runs Chrome. */
    HttpApiEndpoint.post("checkLetterPages", "/api/admin/cover-letters/:id/page-check", {
      params: id,
      success: Schema.Struct({ pages: PagesSchema }),
      error: PRINT,
    }),
    HttpApiEndpoint.put("saveApplication", "/api/admin/applications/:id", {
      params: saved,
      query: saving,
      payload: ApplicationBodySchema,
      error: WRITE,
    }),
    HttpApiEndpoint.delete("deleteApplication", "/api/admin/applications/:id", {
      params: id,
      error: WRITE,
    }),
    /** "done" moves the next step into the history, "later" moves it three days on. */
    HttpApiEndpoint.post("settleNextStep", "/api/admin/applications/:id/next-step", {
      params: id,
      payload: SettleNextStepSchema,
      error: WRITE,
    }),
    /** Freezes the CV and the letter as they print now. */
    HttpApiEndpoint.post("markApplicationSent", "/api/admin/applications/:id/sent", {
      params: id,
      error: WRITE,
    }),
    HttpApiEndpoint.post("createCompany", "/api/admin/companies", {
      payload: Schema.Struct({ name: CompanyNameSchema }),
      success: CreatedIdSchema,
      error: WRITE,
    }),
    HttpApiEndpoint.put("saveCompany", "/api/admin/companies/:id", {
      params: saved,
      payload: CompanyBodySchema,
      error: WRITE,
    }),
    HttpApiEndpoint.delete("deleteCompany", "/api/admin/companies/:id", {
      params: id,
      error: WRITE,
    }),
    HttpApiEndpoint.post("checkCompany", "/api/admin/companies/:id/check", {
      params: id,
      error: WRITE,
    }),
    /** Reads the job ad at an address; answers its posting's id, also if it was there. */
    HttpApiEndpoint.post("addPosting", "/api/admin/postings", {
      payload: Schema.Struct({ url: PostingUrlSchema }),
      success: CreatedIdSchema,
      error: FETCH,
    }),
    HttpApiEndpoint.put("savePosting", "/api/admin/postings/:id", {
      params: id,
      payload: PostingEditSchema,
      error: WRITE,
    }),
    HttpApiEndpoint.delete("deletePosting", "/api/admin/postings/:id", {
      params: id,
      error: WRITE,
    }),
    HttpApiEndpoint.post("setPostingsStatus", "/api/admin/postings/status", {
      payload: PostingStatusSchema,
      error: WRITE,
    }),
    /** Makes an application from a posting; answers the application's id. */
    HttpApiEndpoint.post("applyToPosting", "/api/admin/postings/:id/application", {
      params: id,
      success: CreatedIdSchema,
      error: WRITE,
    }),
    HttpApiEndpoint.post("scorePosting", "/api/admin/postings/:id/score", {
      params: id,
      success: ScoreRunSchema,
      error: FETCH,
    }),
    /** Scores the postings due for it, for about a minute. */
    HttpApiEndpoint.post("scorePostings", "/api/admin/postings/score", {
      success: ScoreRunSchema,
      error: FETCH,
    }),
    HttpApiEndpoint.put("saveJobSearch", "/api/admin/job-search", {
      payload: Schema.Struct({ notes: JobSearchNotesSchema }),
      error: WRITE,
    }),
    HttpApiEndpoint.post("createCollector", "/api/admin/collectors/:id", {
      params: saved,
      payload: CollectorBodySchema,
      success: CollectorSecretSchema,
      error: WRITE,
    }),
    HttpApiEndpoint.patch("updateCollector", "/api/admin/collectors/:id", {
      params: id,
      payload: CollectorChangeSchema,
      error: WRITE,
    }),
    HttpApiEndpoint.delete("deleteCollector", "/api/admin/collectors/:id", {
      params: id,
      error: WRITE,
    }),
    HttpApiEndpoint.post("runCollector", "/api/admin/collectors/:id/run", {
      params: id,
      success: CollectorRunSchema,
      error: FETCH,
    }),
    HttpApiEndpoint.post("renewCollectorSecret", "/api/admin/collectors/:id/secret", {
      params: id,
      success: CollectorSecretSchema,
      error: WRITE,
    }),
    /** Reads a collector's postings again from what it was sent; answers how many. */
    HttpApiEndpoint.post("rereadCollector", "/api/admin/collectors/:id/reread", {
      params: id,
      success: Schema.Struct({ read: Schema.Finite }),
      error: WRITE,
    }),
  )
  .middleware(AdminSession)
  .annotate(CallerOf, "site") {}

export { AdminWrites };
