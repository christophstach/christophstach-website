import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import { PAGE_CHECKS_API_PATH } from "../data/endpoints.ts";
import {
  BODY,
  BadRequestText,
  COUNTED,
  ConflictText,
  InternalText,
  NotFoundText,
  UnauthorizedText,
} from "../errors.ts";
import { CollectorRunSchema, PageCheckRunSchema } from "../schemas/answers.ts";
import { CallerOf } from "./shared.ts";

// Callers with a secret of their own, `Authorization: Bearer <secret>`. None of
// them opens an admin operation, and a missing or wrong one is a 401, never a
// hint: the header is optional here so its absence isn't a schema's 400.
const bearer = { authorization: Schema.optionalKey(Schema.String) };

class Collectors extends HttpApiGroup.make("collectors").add(
  /**
   * Job ads sent to a collector. What the body holds depends on the collector's
   * type, which only its row says, so its reader decodes it, after the secret.
   */
  HttpApiEndpoint.post("push", "/api/collectors/:id", {
    params: { id: Schema.String },
    headers: bearer,
    payload: Schema.Unknown,
    success: CollectorRunSchema,
    error: [BadRequestText, UnauthorizedText, ConflictText, InternalText, ...BODY, ...COUNTED],
  }).annotate(CallerOf, "machine"),
) {}

const scheduled = {
  headers: bearer,
  success: PageCheckRunSchema,
  /** 404 where no schedule is set up. */
  error: [UnauthorizedText, NotFoundText, InternalText, ...COUNTED],
} as const;

class Schedule extends HttpApiGroup.make("schedule").add(
  HttpApiEndpoint.get("run", PAGE_CHECKS_API_PATH, scheduled).annotate(CallerOf, "machine"),
  /** Its address before the admin was called that. */
  HttpApiEndpoint.get("runLegacy", "/api/desk/page-checks", scheduled).annotate(
    CallerOf,
    "machine",
  ),
) {}

export { Collectors, Schedule };
