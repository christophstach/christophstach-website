import { createSelectSchema } from "drizzle-orm/effect-schema";
import { Schema } from "effect";
import { backgroundJobs } from "../../server/db/schema.ts";
import { validateStored } from "./validate.ts";

const job = createSelectSchema(backgroundJobs);

/** The ledger of background work. */
export const stored = {
  jobClaims: validateStored(
    Schema.Array(Schema.Struct({ entity: job.fields.entity, attempts: job.fields.attempts })),
  ),
  jobTroubles: validateStored(
    Schema.Array(
      Schema.Struct({
        kind: job.fields.kind,
        status: job.fields.status,
        error: job.fields.error,
        count: Schema.Int,
      }),
    ),
  ),
};
