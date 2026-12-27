import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import { CvLayoutSchema } from "../data/cv-print-layout.ts";
import { BadRequestError, InternalError, NotFoundError } from "../errors.ts";
import {
  AdminUserSchema,
  ApplicationRecordSchema,
  CollectorRecordSchema,
  CompanyRecordSchema,
  ContentSchema,
  CoverLetterRecordSchema,
  CvListSchema,
  JobSearchSchema,
  PostingRecordSchema,
  PrintedCvSchema,
  PrintedLetterSchema,
  ProfileSchema,
  ProjectRecordSchema,
} from "../schemas/answers.ts";
import { listOf } from "../schemas/fields.ts";
import { AdminSession, CallerOf } from "./shared.ts";

const id = { id: Schema.String };
/** 400 for a stored CV that picks what is no longer there. */
const PRINT_FAILURES = [BadRequestError, NotFoundError, InternalError] as const;

/** Trial layout steps for a print: all of them, or none for the CV's own. */
const TrialLayoutSchema = Schema.Struct({
  spacing: Schema.optionalKey(CvLayoutSchema.fields.spacing),
  textSize: Schema.optionalKey(CvLayoutSchema.fields.textSize),
  margin: Schema.optionalKey(CvLayoutSchema.fields.margin),
}).pipe(
  Schema.check(
    Schema.makeFilter(
      ({ spacing, textSize, margin }) => {
        const given = [spacing, textSize, margin].filter((step) => step !== undefined).length;

        return given === 0 || given === 3;
      },
      { message: "A trial layout needs its spacing, text size and margin." },
    ),
  ),
);

/** What the admin reads. The endpoints carry the names of the reads in web's src/lib/admin. */
class AdminReads extends HttpApiGroup.make("adminReads")
  .add(
    HttpApiEndpoint.get("user", "/api/admin/user", { success: AdminUserSchema }),
    HttpApiEndpoint.get("cvs", "/api/admin/cvs", {
      success: CvListSchema,
      error: InternalError,
    }),
    HttpApiEndpoint.get("applications", "/api/admin/applications", {
      success: listOf(ApplicationRecordSchema),
      error: InternalError,
    }),
    HttpApiEndpoint.get("coverLetters", "/api/admin/cover-letters", {
      success: listOf(CoverLetterRecordSchema),
      error: InternalError,
    }),
    HttpApiEndpoint.get("content", "/api/admin/content", {
      success: ContentSchema,
      error: InternalError,
    }),
    HttpApiEndpoint.get("profile", "/api/admin/profile", {
      success: ProfileSchema,
      error: InternalError,
    }),
    HttpApiEndpoint.get("projects", "/api/admin/projects", {
      success: listOf(ProjectRecordSchema),
      error: InternalError,
    }),
    HttpApiEndpoint.get("postings", "/api/admin/postings", {
      success: listOf(PostingRecordSchema),
      error: InternalError,
    }),
    HttpApiEndpoint.get("collectors", "/api/admin/collectors", {
      success: listOf(CollectorRecordSchema),
      error: InternalError,
    }),
    HttpApiEndpoint.get("companies", "/api/admin/companies", {
      success: listOf(CompanyRecordSchema),
      error: InternalError,
    }),
    HttpApiEndpoint.get("jobSearch", "/api/admin/job-search", {
      success: JobSearchSchema,
      error: InternalError,
    }),
    /** A CV as /admin/cv-print/<id> prints it. */
    HttpApiEndpoint.get("cvPrint", "/api/admin/cvs/:id/print", {
      params: id,
      query: TrialLayoutSchema,
      success: PrintedCvSchema,
      error: PRINT_FAILURES,
    }),
    HttpApiEndpoint.get("letterPrint", "/api/admin/cover-letters/:id/print", {
      params: id,
      success: PrintedLetterSchema,
      error: PRINT_FAILURES,
    }),
    HttpApiEndpoint.get("sentCv", "/api/admin/applications/:id/sent-cv/print", {
      params: id,
      success: PrintedCvSchema,
      error: PRINT_FAILURES,
    }),
    HttpApiEndpoint.get("sentLetter", "/api/admin/applications/:id/sent-letters/:letter/print", {
      params: { ...id, letter: Schema.String },
      success: PrintedLetterSchema,
      error: PRINT_FAILURES,
    }),
  )
  .middleware(AdminSession)
  .annotate(CallerOf, "site") {}

export { AdminReads, TrialLayoutSchema };
