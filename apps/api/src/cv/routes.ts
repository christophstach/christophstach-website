import {
  AdminDocuments,
  AdminReads,
  AdminWrites,
  PublicData,
  PublicDocuments,
  SchemaFailures,
} from "@christophstach/contracts";
import type { CvLayout } from "@christophstach/contracts/data/cv-print-layout";
import { paths } from "@christophstach/contracts/lib/paths";
import { Effect, Layer } from "effect";
import { HttpApi, HttpApiBuilder, HttpApiGroup } from "effect/http-api";
import { toContract } from "../contract-errors.ts";
import { privatePdf, publicPdf } from "../print/answers.ts";
import { checkPagesEffect, printCvByIdEffect } from "../print/cv-pages.ts";
import { renderPdfEffect } from "../print/cv-pdf.ts";
import { currentRequest } from "../request.ts";
import { Observed } from "../telemetry.ts";
import { toCvBody, toEntryRecordEffect, toProjectRecord, toSkillGroupsEffect } from "./bodies.ts";
import { listEntriesEffect, listSkillGroupsEffect, loadCvHomeEffect } from "./cv-content.ts";
import {
  type Mark,
  deleteCvEffect,
  listCvsEffect,
  printStoredCvEffect,
  requireCvEffect,
  requireMarkedCvEffect,
} from "./cvs.ts";
import { listProjectsEffect } from "./projects.ts";
import {
  publishCvEffect,
  publishEntryEffect,
  publishProjectEffect,
  publishRoleEffect,
  publishSkillGroupsEffect,
  unpublishEntryEffect,
  unpublishProjectEffect,
} from "./publish.ts";
import { sitemapEffect } from "./sitemap.ts";

/** CV content, projects, CVs and their prints. */
export const CvApi = HttpApi.make("cv")
  .add(PublicData)
  .add(PublicDocuments)
  .add(
    HttpApiGroup.make("adminReads").add(
      AdminReads.endpoints.cvs,
      AdminReads.endpoints.content,
      AdminReads.endpoints.projects,
      AdminReads.endpoints.cvPrint,
    ),
  )
  .add(
    HttpApiGroup.make("adminWrites").add(
      AdminWrites.endpoints.saveEntry,
      AdminWrites.endpoints.deleteEntry,
      AdminWrites.endpoints.saveSkillGroups,
      AdminWrites.endpoints.saveProject,
      AdminWrites.endpoints.deleteProject,
      AdminWrites.endpoints.saveCv,
      AdminWrites.endpoints.deleteCv,
      AdminWrites.endpoints.markCv,
      AdminWrites.endpoints.checkCvPages,
    ),
  )
  .add(HttpApiGroup.make("adminDocuments").add(AdminDocuments.endpoints.cv))
  .middleware(SchemaFailures)
  .middleware(Observed);

function markedCv(mark: Mark) {
  return requireMarkedCvEffect(mark).pipe(
    Effect.flatMap(printStoredCvEffect),
    Effect.mapError(toContract),
  );
}

const Public = Layer.mergeAll(
  HttpApiBuilder.group(CvApi, "publicData", (handlers) =>
    handlers.handleAll({
      home: () =>
        loadCvHomeEffect().pipe(
          Effect.map(({ experience, degreeCount, skillGroups }) => ({
            experience,
            degreeCount,
            skillGroups,
          })),
          Effect.mapError(toContract),
        ),
      websiteCv: () => markedCv("isWebsite"),
      primaryCv: () => markedCv("isPrimary"),
      cvHome: () =>
        loadCvHomeEffect().pipe(
          Effect.map(({ experience, skillGroups }) => ({ experience, skills: skillGroups })),
          Effect.mapError(toContract),
        ),
      // Not the profile: it holds the address and the phone number.
      cvWebsite: () =>
        markedCv("isWebsite").pipe(
          Effect.map(({ experience, education, projects }) => ({
            experience,
            education,
            projects,
          })),
        ),
      sitemap: () => sitemapEffect,
    }),
  ),
  HttpApiBuilder.group(CvApi, "publicDocuments", (handlers) =>
    handlers.handle("cv", () =>
      currentRequest.pipe(
        Effect.flatMap((request) => renderPdfEffect(request, paths["cv-print"]())),
        Effect.map((pdf) => publicPdf(pdf, "christoph-stach-cv.pdf")),
        Effect.mapError(toContract),
      ),
    ),
  ),
);

/** The contract lets all three steps through, or none. */
function trialLayout({ spacing, textSize, margin }: Partial<CvLayout>): CvLayout | undefined {
  return spacing === undefined || textSize === undefined || margin === undefined
    ? undefined
    : { spacing, textSize, margin };
}

const Reads = Layer.mergeAll(
  HttpApiBuilder.group(CvApi, "adminReads", (handlers) =>
    handlers.handleAll({
      cvs: () => listCvsEffect().pipe(Effect.mapError(toContract)),
      content: () =>
        Effect.all(
          { entries: listEntriesEffect(), skills: listSkillGroupsEffect() },
          { concurrency: "unbounded" },
        ).pipe(Effect.mapError(toContract)),
      projects: () => listProjectsEffect().pipe(Effect.mapError(toContract)),
      cvPrint: ({ params, query }) =>
        printCvByIdEffect(params.id, trialLayout(query)).pipe(Effect.mapError(toContract)),
    }),
  ),
  HttpApiBuilder.group(CvApi, "adminDocuments", (handlers) =>
    handlers.handle("cv", ({ params }) =>
      Effect.gen(function* () {
        const { id } = yield* requireCvEffect(params.id);
        const request = yield* currentRequest;
        const pdf = yield* renderPdfEffect(request, paths.admin["cv-print"](id), true);

        return privatePdf(pdf, `christoph-stach-cv-${id}.pdf`);
      }).pipe(Effect.mapError(toContract)),
    ),
  ),
);

const Writes = HttpApiBuilder.group(CvApi, "adminWrites", (handlers) =>
  handlers.handleAll({
    saveEntry: ({ params, query, payload }) =>
      Effect.gen(function* () {
        const entry = yield* toEntryRecordEffect(params.id, payload);

        return yield* publishEntryEffect(yield* currentRequest, entry, query);
      }).pipe(Effect.mapError(toContract)),
    deleteEntry: ({ params }) =>
      currentRequest.pipe(
        Effect.flatMap((request) => unpublishEntryEffect(request, params.id)),
        Effect.mapError(toContract),
      ),
    saveSkillGroups: ({ payload }) =>
      Effect.gen(function* () {
        const groups = yield* toSkillGroupsEffect(payload);

        return yield* publishSkillGroupsEffect(yield* currentRequest, groups);
      }).pipe(Effect.mapError(toContract)),
    saveProject: ({ params, query, payload }) =>
      currentRequest.pipe(
        Effect.flatMap((request) =>
          publishProjectEffect(request, toProjectRecord(params.id, payload), query),
        ),
        Effect.mapError(toContract),
      ),
    deleteProject: ({ params }) =>
      currentRequest.pipe(
        Effect.flatMap((request) => unpublishProjectEffect(request, params.id)),
        Effect.mapError(toContract),
      ),
    saveCv: ({ params, query, payload }) =>
      currentRequest.pipe(
        Effect.flatMap((request) => publishCvEffect(request, toCvBody(params.id, payload), query)),
        Effect.mapError(toContract),
      ),
    deleteCv: ({ params }) => deleteCvEffect(params.id).pipe(Effect.mapError(toContract)),
    markCv: ({ params, payload }) =>
      currentRequest.pipe(
        Effect.flatMap((request) => publishRoleEffect(request, params.id, payload.role)),
        Effect.mapError(toContract),
      ),
    checkCvPages: ({ params, payload }) =>
      currentRequest.pipe(
        Effect.flatMap((request) => checkPagesEffect(request, params.id, payload.trial)),
        Effect.mapError(toContract),
      ),
  }),
);

const Handlers = Layer.mergeAll(Public, Reads, Writes);

export const CvRoutes = HttpApiBuilder.layer(CvApi).pipe(Layer.provide(Handlers));
