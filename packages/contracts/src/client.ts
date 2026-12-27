import { Cause, Effect, Exit, Layer, Result, Schema } from "effect";
import { FetchHttpClient, HttpClient, HttpClientError } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { Api } from "./api/index.ts";
import { BadRequestError } from "./errors.ts";

// The typed client, for the site's server (the service binding's `fetch`). A browser
// could load it too, at the price of 70 kB (gzip). Endpoints come as Effects; `runCall`
// turns one into a promise that rejects with an error a page can show.

/** The API couldn't be asked, or what it answered is not in the contract. */
class ApiCallError extends Schema.TaggedError<ApiCallError, { readonly brand: unique symbol }>()(
  "ApiCallError",
  {
    reason: Schema.Literals(["unreachable", "invalid-answer"]),
    message: Schema.String,
  },
) {}

const unreachable = () =>
  new ApiCallError({
    reason: "unreachable",
    message: "The server could not be reached. Try again.",
  });

const invalidAnswer = () =>
  new ApiCallError({
    reason: "invalid-answer",
    message: "The server sent an unexpected answer. Reload the page and try again.",
  });

/**
 * What a call fails with beside the endpoint's own failures: nothing that says
 * how the schema or the transport put it, so no private value reaches a page or a log.
 */
function controlled(error: unknown): unknown {
  if (HttpClientError.isHttpClientError(error)) {
    return error.response === undefined ? unreachable() : invalidAnswer();
  }

  return Schema.isSchemaError(error) ? invalidAnswer() : error;
}

interface ClientOptions {
  /** The site's origin; the browser leaves it out. */
  readonly baseUrl?: string;
  /** `fetch`, or the service binding's. */
  readonly fetch?: typeof globalThis.fetch;
}

/** A client for every operation of the API. */
function makeApiClient({ baseUrl, fetch }: ClientOptions = {}) {
  const http = Effect.runSync(
    HttpClient.HttpClient.pipe(
      Effect.provide(
        fetch === undefined
          ? FetchHttpClient.layer
          : FetchHttpClient.layer.pipe(
              Layer.provideMerge(Layer.succeed(FetchHttpClient.Fetch, fetch)),
            ),
      ),
    ),
  );

  return Effect.runSync(
    HttpApiClient.makeWith(Api, {
      httpClient: http,
      ...(baseUrl === undefined ? {} : { baseUrl }),
      transformResponse: Effect.mapError(controlled),
    }),
  );
}

type ApiClient = ReturnType<typeof makeApiClient>;

/**
 * Runs a call. It rejects with the endpoint's own failure, a `BadRequestError`
 * for a request that doesn't fit its schema (nothing was sent), or an
 * `ApiCallError`.
 */
async function runCall<A, E>(call: Effect.Effect<A, E>): Promise<A> {
  const exit = await Effect.runPromiseExit(call);

  if (Exit.isSuccess(exit)) {
    return exit.value;
  }

  const failure = Cause.findError(exit.cause);

  if (Result.isFailure(failure)) {
    throw Cause.squash(exit.cause);
  }

  const error: unknown = failure.success;
  // Answers are decoded inside `transformResponse`, so this one is the request's.
  throw Schema.isSchemaError(error)
    ? new BadRequestError({ message: error.message })
    : controlled(error);
}

export { ApiCallError, makeApiClient, runCall };
export type { ApiClient, ClientOptions };
