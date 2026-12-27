import { Effect, Option, Schema } from "effect";
import { DatabaseError } from "../effect/errors.ts";

// What a query returns, checked before it is used. The schemas per area are in
// the files beside this one; each exports its own `stored`.

// Keep the original values and order, including optional historical fields.
// Never attach the schema issue (which contains the row) to an error.
export function validateStored(schema: Schema.ConstraintDecoder<unknown>) {
  const decode = Schema.decodeUnknownOption(schema);
  return <A, E, R>(read: Effect.Effect<A, E, R>): Effect.Effect<A, E | DatabaseError, R> =>
    Effect.tap(read, (value) =>
      Option.isSome(decode(value))
        ? Effect.void
        : Effect.logWarning("Stored data is invalid.").pipe(
            Effect.andThen(new DatabaseError({ message: "Invalid stored data." })),
          ),
    );
}

/** How full each page of a print is, 0 to 1. */
export const PageFillsSchema = Schema.Array(
  Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 })),
);
