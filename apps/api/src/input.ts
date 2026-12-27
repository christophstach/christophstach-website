import { Effect, type Schema } from "effect";
import { SLUG_PATTERN } from "@christophstach/contracts/schemas/fields";
import { BadRequestError } from "./effect/errors.ts";
import { decodeUnknownEffect } from "./effect/schema.ts";

// Rules for what is sent that a field's schema can't hold. The schemas are the
// contract's (packages/contracts/src/schemas).

/**
 * Decodes an unknown input (a request body, a server function argument) with an
 * Effect v4 Schema, failing with `BadRequestError`.
 */
function decodeBodyEffect<S extends Schema.ConstraintDecoder<unknown>>(
  schema: S,
  value: unknown,
  messagePrefix?: string,
): Effect.Effect<S["Type"], BadRequestError> {
  return decodeUnknownEffect(schema, value, messagePrefix);
}

/** Parses a Request's JSON body, failing with `BadRequestError` if it isn't valid JSON. */
function readJsonEffect(request: Request): Effect.Effect<unknown, BadRequestError> {
  return Effect.tryPromise({
    try: () => request.json(),
    catch: (cause) => new BadRequestError({ message: "The body is no JSON.", cause }),
  });
}

/** Fails with `BadRequestError` unless the id is a URL slug, e.g. "ai-platform". */
function requireSlugEffect(id: string): Effect.Effect<string, BadRequestError> {
  return Effect.gen(function* () {
    if (!SLUG_PATTERN.test(id)) {
      return yield* new BadRequestError({
        message: `"${id}" is no valid id: use lowercase letters, digits and hyphens.`,
      });
    }

    return id;
  });
}

/** Fails with `BadRequestError` when an id appears twice. */
function requireUniqueEffect(
  ids: readonly string[],
  what: string,
): Effect.Effect<void, BadRequestError> {
  return Effect.suspend(() => {
    const seen = new Set<string>();

    for (const id of ids) {
      if (seen.has(id)) {
        return Effect.fail(
          new BadRequestError({
            message: `The ${what} id "${id}" is used twice.`,
          }),
        );
      }

      seen.add(id);
    }

    return Effect.void;
  });
}

export { decodeBodyEffect, readJsonEffect, requireSlugEffect, requireUniqueEffect };
