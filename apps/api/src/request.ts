import { Effect } from "effect";
import { HttpServerRequest } from "effect/http";

/** The request as the site sent it on: the visitor's own, its public URL included. */
export const currentRequest = HttpServerRequest.HttpServerRequest.pipe(
  Effect.flatMap((request) => HttpServerRequest.toWeb(request)),
  // Only a request that didn't come in as one can fail here.
  Effect.orDie,
);
