import "server-only";
import { env as workerEnv } from "cloudflare:workers";
import { Schema } from "effect";

// All this Worker is given (infra/src/alchemy.run.ts): the request limits
// (request-admission.ts), its stage, the deployment's id, and the private API.
// The database and every secret are the API's.

const BindingsSchema = Schema.Struct({
  APP_STAGE: Schema.optional(Schema.String),
  /** This deployment, which the API knows by the same id. */
  WEB_BUILD_ID: Schema.NonEmptyString,
  API: Schema.declare<Pick<Fetcher, "fetch">>(
    (value): value is Pick<Fetcher, "fetch"> =>
      typeof value === "object" &&
      value !== null &&
      "fetch" in value &&
      typeof value.fetch === "function",
  ),
});

const decodeBindings = Schema.decodeUnknownSync(BindingsSchema);

let decoded: typeof BindingsSchema.Type | undefined;

/** The bindings, checked on first use. */
export function siteEnv(): typeof BindingsSchema.Type {
  decoded ??= decodeBindings(workerEnv);

  return decoded;
}
