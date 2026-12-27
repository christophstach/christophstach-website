import { observe } from "@christophstach/contracts/telemetry/request";
import { readTraceHeader } from "@christophstach/contracts/telemetry/trace-header";
import { Context, Layer } from "effect";
import { HttpMiddleware } from "effect/http";
import { makeApi } from "./api.ts";
import { AfterResponse } from "./deployment.ts";
import { DeploymentLive } from "./deployment-live.ts";
import { DatabaseLive } from "./effect/db.ts";
import { runScheduledPageChecks } from "./schedule/scheduled-page-checks.ts";
import { apiOperation } from "./telemetry.ts";

// The private API Worker. It has no route of its own: only the site calls it,
// over a service binding (infra/src/alchemy.run.ts).

const { handler } = makeApi(Layer.mergeAll(DatabaseLive, DeploymentLive));

type RunContext = Pick<ExecutionContext, "waitUntil">;

/** Whatever this Worker does is observed with its own context's `waitUntil`. */
function observedBy(bindings: unknown, ctx: RunContext) {
  return {
    worker: "api" as const,
    bindings,
    waitUntil: (work: Promise<unknown>) => {
      ctx.waitUntil(work);
    },
  };
}

function answer(request: Request, bindings: unknown, ctx: RunContext): Promise<Response> {
  return observe(
    observedBy(bindings, ctx),
    {
      name: apiOperation(request),
      method: request.method,
      // Set by the site or the schedule below; the site drops one a visitor sends.
      parent: readTraceHeader(request.headers),
    },
    ({ context, keep }) =>
      handler(
        request,
        context.pipe(
          Context.add(AfterResponse, keep),
          // Effect's own span of a request holds its URL and headers.
          Context.add(HttpMiddleware.TracerDisabledWhen, () => true),
        ),
      ),
  );
}

export default {
  fetch: answer,
  /** Every 15 minutes on production, where infra/src/alchemy.run.ts sets the crons. */
  scheduled(_controller: unknown, bindings: unknown, ctx: RunContext): void {
    ctx.waitUntil(
      observe(
        observedBy(bindings, ctx),
        { name: "schedule.trigger", event: "Schedule completed." },
        ({ context }) =>
          runScheduledPageChecks((request) => answer(request, bindings, ctx), bindings, context),
      ),
    );
  },
};
