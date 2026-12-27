import {
  AdminReads,
  AdminWrites,
  Collectors,
  Schedule,
  SchemaFailures,
} from "@christophstach/contracts";
import { Effect, Layer } from "effect";
import { HttpEffect, HttpServerResponse } from "effect/http";
import { HttpApi, HttpApiBuilder, HttpApiGroup } from "effect/http-api";
import { toContract } from "../contract-errors.ts";
import {
  addPostingByUrlEffect,
  describeCompanyEffect,
  editPostingEffect,
  recheckCompanyEffect,
  scoreDueNowEffect,
  scorePostingNowEffect,
} from "../enrichment/on-demand.ts";
import { currentRequest } from "../request.ts";
import { Observed } from "../telemetry.ts";
import { runPageCheckJobEffect } from "../schedule/page-check-job.ts";
import {
  createCollectorEffect,
  deleteCollectorEffect,
  listCollectorsEffect,
  receiveEffect,
  renewSecretEffect,
  rereadCollectorEffect,
  runCollectorEffect,
  updateCollectorEffect,
} from "./collector-store.ts";

const writes = AdminWrites.endpoints;

/** Collectors, what asks the company check or the scoring, and the schedule. */
export const CollectorsApi = HttpApi.make("collectors")
  .add(HttpApiGroup.make("adminReads").add(AdminReads.endpoints.collectors))
  .add(
    HttpApiGroup.make("adminWrites").add(
      writes.createCompany,
      writes.checkCompany,
      writes.addPosting,
      writes.savePosting,
      writes.scorePosting,
      writes.scorePostings,
      writes.createCollector,
      writes.updateCollector,
      writes.deleteCollector,
      writes.runCollector,
      writes.renewCollectorSecret,
      writes.rereadCollector,
    ),
  )
  .add(Collectors)
  .add(Schedule)
  .middleware(SchemaFailures)
  .middleware(Observed);

const Reads = HttpApiBuilder.group(CollectorsApi, "adminReads", (handlers) =>
  handlers.handle("collectors", () => listCollectorsEffect().pipe(Effect.mapError(toContract))),
);

const Writes = HttpApiBuilder.group(CollectorsApi, "adminWrites", (handlers) =>
  handlers.handleAll({
    createCompany: ({ payload }) =>
      describeCompanyEffect(payload.name).pipe(
        Effect.map((id) => ({ id })),
        Effect.mapError(toContract),
      ),
    checkCompany: ({ params }) => recheckCompanyEffect(params.id).pipe(Effect.mapError(toContract)),
    addPosting: ({ payload }) =>
      addPostingByUrlEffect(payload.url).pipe(
        Effect.map((id) => ({ id })),
        Effect.mapError(toContract),
      ),
    savePosting: ({ params, payload }) =>
      editPostingEffect(params.id, payload).pipe(Effect.mapError(toContract)),
    scorePosting: ({ params }) =>
      scorePostingNowEffect(params.id).pipe(Effect.mapError(toContract)),
    scorePostings: () => scoreDueNowEffect(),
    createCollector: ({ params, payload }) =>
      createCollectorEffect(params.id, payload.type, payload.label, payload.board ?? null).pipe(
        Effect.map((secret) => ({ secret })),
        Effect.mapError(toContract),
      ),
    updateCollector: ({ params, payload }) =>
      updateCollectorEffect(params.id, payload).pipe(Effect.mapError(toContract)),
    deleteCollector: ({ params }) =>
      deleteCollectorEffect(params.id).pipe(Effect.mapError(toContract)),
    runCollector: ({ params }) => runCollectorEffect(params.id).pipe(Effect.mapError(toContract)),
    renewCollectorSecret: ({ params }) =>
      renewSecretEffect(params.id).pipe(
        Effect.map((secret) => ({ secret })),
        Effect.mapError(toContract),
      ),
    rereadCollector: ({ params }) =>
      rereadCollectorEffect(params.id).pipe(
        Effect.map((read) => ({ read })),
        Effect.mapError(toContract),
      ),
  }),
);

/** Whatever a machine is answered, no cache keeps it. */
const uncached = HttpEffect.appendPreResponseHandler((_request, response) =>
  Effect.succeed(HttpServerResponse.setHeader(response, "cache-control", "private, no-store")),
);

const Push = HttpApiBuilder.group(CollectorsApi, "collectors", (handlers) =>
  // Raw: the body is read after the secret. A 400 before it would tell a sender
  // without one that the collector exists.
  handlers.handleRaw("push", ({ params }) =>
    uncached.pipe(
      Effect.andThen(currentRequest),
      Effect.flatMap((request) => receiveEffect(params.id, request)),
      Effect.mapError(toContract),
    ),
  ),
);

const pageChecks = uncached.pipe(
  Effect.andThen(currentRequest),
  Effect.flatMap(runPageCheckJobEffect),
  Effect.mapError(toContract),
);

const Scheduled = HttpApiBuilder.group(CollectorsApi, "schedule", (handlers) =>
  handlers.handleAll({ run: () => pageChecks, runLegacy: () => pageChecks }),
);

export const CollectorsRoutes = HttpApiBuilder.layer(CollectorsApi).pipe(
  Layer.provide([Reads, Writes, Push, Scheduled]),
);
