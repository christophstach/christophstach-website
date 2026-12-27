import { BadRequestError, InternalError, SchemaFailures } from "@christophstach/contracts";
import { Effect } from "effect";
import { HttpApiMiddleware } from "effect/http-api";

/**
 * Answers what doesn't fit the contract. A request learns which rule it broke,
 * in the words the schemas have for the admin. An answer of ours that breaks one
 * is our fault: it's logged by its place alone, since the issue quotes the data.
 */
export const SchemaFailuresLive = HttpApiMiddleware.layerSchemaErrorTransform(
  SchemaFailures,
  (error) =>
    error.kind === "Body" || error.kind === "ResponseHeaders"
      ? Effect.logError("The API answered outside its contract.", { kind: error.kind }).pipe(
          Effect.andThen(new InternalError({ message: "The server made an invalid answer." })),
        )
      : Effect.fail(new BadRequestError({ message: error.cause.message })),
);
