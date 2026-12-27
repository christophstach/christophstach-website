import { AdminDocuments, AdminReads, AdminWrites, SchemaFailures } from "@christophstach/contracts";
import { Effect, Layer } from "effect";
import { HttpApi, HttpApiBuilder, HttpApiGroup } from "effect/http-api";
import {
  deleteCompanyEffect,
  listCompaniesEffect,
  saveCompanyEffect,
} from "../companies/companies.ts";
import { toContract } from "../contract-errors.ts";
import { applyToPostingEffect } from "../postings/apply.ts";
import { loadJobSearchEffect, saveJobSearchEffect } from "../postings/job-search.ts";
import {
  deletePostingEffect,
  listPostingsEffect,
  setPostingsStatusEffect,
} from "../postings/postings.ts";
import { scoreModel } from "../postings/score-model.ts";
import { privatePdf } from "../print/answers.ts";
import { currentRequest } from "../request.ts";
import { Observed } from "../telemetry.ts";
import {
  deleteApplicationEffect,
  listApplicationsEffect,
  saveApplicationEffect,
} from "./applications.ts";
import {
  deleteCoverLetterEffect,
  listCoverLettersEffect,
  printCoverLetterEffect,
  saveCoverLetterEffect,
} from "./cover-letters.ts";
import { letterPdfEffect, sentCvPdfEffect, sentLetterPdfEffect } from "./documents.ts";
import { settleNextStepEffect, toApplicationEffect } from "./history.ts";
import { checkLetterPagesEffect } from "./letter-pages.ts";
import { markSentEffect, sentCvEffect, sentLetterEffect } from "./sent-copies.ts";

const reads = AdminReads.endpoints;
const writes = AdminWrites.endpoints;
const documents = AdminDocuments.endpoints;

/**
 * Applications with their letters and frozen copies, companies, postings and the
 * search notes: all private, so no write has a public page to renew. What asks
 * the company check, the scoring or a collector comes with those.
 */
export const ApplicationsApi = HttpApi.make("applications")
  .add(
    HttpApiGroup.make("adminReads").add(
      reads.applications,
      reads.coverLetters,
      reads.postings,
      reads.companies,
      reads.jobSearch,
      reads.letterPrint,
      reads.sentCv,
      reads.sentLetter,
    ),
  )
  .add(
    HttpApiGroup.make("adminWrites").add(
      writes.saveLetter,
      writes.deleteLetter,
      writes.checkLetterPages,
      writes.saveApplication,
      writes.deleteApplication,
      writes.settleNextStep,
      writes.markApplicationSent,
      writes.saveCompany,
      writes.deleteCompany,
      writes.deletePosting,
      writes.setPostingsStatus,
      writes.applyToPosting,
      writes.saveJobSearch,
    ),
  )
  .add(
    HttpApiGroup.make("adminDocuments").add(
      documents.letter,
      documents.sentCv,
      documents.sentLetter,
    ),
  )
  .middleware(SchemaFailures)
  .middleware(Observed);

const Reads = HttpApiBuilder.group(ApplicationsApi, "adminReads", (handlers) =>
  handlers
    .handle("applications", () => listApplicationsEffect().pipe(Effect.mapError(toContract)))
    .handle("coverLetters", () => listCoverLettersEffect().pipe(Effect.mapError(toContract)))
    .handle("postings", () => listPostingsEffect().pipe(Effect.mapError(toContract)))
    .handle("companies", () => listCompaniesEffect().pipe(Effect.mapError(toContract)))
    .handle("jobSearch", () =>
      loadJobSearchEffect().pipe(
        Effect.map((search) => ({ ...search, model: scoreModel() })),
        Effect.mapError(toContract),
      ),
    )
    .handle("letterPrint", ({ params }) =>
      printCoverLetterEffect(params.id).pipe(Effect.mapError(toContract)),
    )
    .handle("sentCv", ({ params }) => sentCvEffect(params.id).pipe(Effect.mapError(toContract)))
    .handle("sentLetter", ({ params }) =>
      sentLetterEffect(params.id, params.letter).pipe(Effect.mapError(toContract)),
    ),
);

const Writes = HttpApiBuilder.group(ApplicationsApi, "adminWrites", (handlers) =>
  handlers
    .handle("saveLetter", ({ params, query, payload }) =>
      saveCoverLetterEffect({ ...payload, id: params.id }, query).pipe(Effect.mapError(toContract)),
    )
    .handle("deleteLetter", ({ params }) =>
      deleteCoverLetterEffect(params.id).pipe(Effect.mapError(toContract)),
    )
    .handle("checkLetterPages", ({ params }) =>
      currentRequest.pipe(
        Effect.flatMap((request) => checkLetterPagesEffect(request, params.id)),
        Effect.mapError(toContract),
      ),
    )
    .handle("saveApplication", ({ params, query, payload }) =>
      toApplicationEffect(params.id, payload).pipe(
        Effect.flatMap((application) => saveApplicationEffect(application, query)),
        Effect.mapError(toContract),
      ),
    )
    .handle("deleteApplication", ({ params }) =>
      deleteApplicationEffect(params.id).pipe(Effect.mapError(toContract)),
    )
    .handle("settleNextStep", ({ params, payload }) =>
      settleNextStepEffect(params.id, payload).pipe(Effect.mapError(toContract)),
    )
    .handle("markApplicationSent", ({ params }) =>
      markSentEffect(params.id).pipe(Effect.mapError(toContract)),
    )
    .handle("saveCompany", ({ params, payload }) =>
      saveCompanyEffect({ ...payload, id: params.id }).pipe(Effect.mapError(toContract)),
    )
    .handle("deleteCompany", ({ params }) =>
      deleteCompanyEffect(params.id).pipe(Effect.mapError(toContract)),
    )
    .handle("deletePosting", ({ params }) =>
      deletePostingEffect(params.id).pipe(Effect.mapError(toContract)),
    )
    .handle("setPostingsStatus", ({ payload }) =>
      setPostingsStatusEffect(payload.ids, payload.status).pipe(Effect.mapError(toContract)),
    )
    .handle("applyToPosting", ({ params }) =>
      applyToPostingEffect(params.id).pipe(
        Effect.map((id) => ({ id })),
        Effect.mapError(toContract),
      ),
    )
    .handle("saveJobSearch", ({ payload }) =>
      saveJobSearchEffect(payload.notes).pipe(Effect.mapError(toContract)),
    ),
);

const Documents = HttpApiBuilder.group(ApplicationsApi, "adminDocuments", (handlers) =>
  handlers
    .handle("letter", ({ params }) =>
      currentRequest.pipe(
        Effect.flatMap((request) => letterPdfEffect(request, params.id)),
        Effect.map(({ pdf, filename }) => privatePdf(pdf, filename)),
        Effect.mapError(toContract),
      ),
    )
    .handle("sentCv", ({ params }) =>
      currentRequest.pipe(
        Effect.flatMap((request) => sentCvPdfEffect(request, params.id)),
        Effect.map(({ pdf, filename }) => privatePdf(pdf, filename)),
        Effect.mapError(toContract),
      ),
    )
    .handle("sentLetter", ({ params }) =>
      currentRequest.pipe(
        Effect.flatMap((request) => sentLetterPdfEffect(request, params.id, params.letter)),
        Effect.map(({ pdf, filename }) => privatePdf(pdf, filename)),
        Effect.mapError(toContract),
      ),
    ),
);

export const ApplicationsRoutes = HttpApiBuilder.layer(ApplicationsApi).pipe(
  Layer.provide([Reads, Writes, Documents]),
);
