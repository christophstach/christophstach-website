import { createSelectSchema } from "drizzle-orm/effect-schema";
import { Schema } from "effect";
import { AtsBoardSchema } from "@christophstach/contracts/schemas/bodies";
import { collectors } from "../../server/db/schema.ts";
import { validateStored } from "./validate.ts";

/** Collectors, and how many postings each brought. */
export const stored = {
  collectors: validateStored(
    Schema.Array(createSelectSchema(collectors, { board: Schema.NullOr(AtsBoardSchema) })),
  ),
  counts: validateStored(
    Schema.Array(
      Schema.Struct({
        collectorId: Schema.NullOr(Schema.String),
        postings: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
      }),
    ),
  ),
};
