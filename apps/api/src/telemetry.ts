import { operationAt } from "@christophstach/contracts";
import { noteError } from "@christophstach/contracts/telemetry/tracer";
import { errorOf } from "@christophstach/contracts/telemetry/fields";
import { Effect, Layer } from "effect";
import { HttpApiMiddleware } from "effect/http-api";

// What the API adds to the telemetry both Workers share (contracts/telemetry): what a
// request is called, and why it failed. worker.ts opens and closes each request.

/** The operation of an address, by the contract's id; a visitor's own path is never repeated. */
export function apiOperation(request: Request): string {
  const { pathname } = new URL(request.url);

  return (
    operationAt(request.method, pathname) ??
    (/^\/api\/auth(?:\/|$)/u.test(pathname) ? "auth.other" : "unmatched")
  );
}

/**
 * Around everything an endpoint does, its session check included: by the time there is an
 * answer, the error is gone.
 */
export class Observed extends HttpApiMiddleware.Service<Observed>()("api/Observed") {}

export const ObservedLive = Layer.succeed(Observed, (handler) =>
  Effect.tapCause(handler, (cause) => noteError(errorOf(cause))),
);
