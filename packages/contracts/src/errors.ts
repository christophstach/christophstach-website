import { Schema, SchemaTransformation } from "effect";
import { HttpApiSchema } from "effect/http-api";
import { ADMISSION, type AdmissionCode } from "./data/admission.ts";

// Every failure the API answers, one class per status. A `message` is written
// for the admin to show: never a driver's or another service's own words.
// `status` is what the browser's session handling reads (src/lib/query.ts in web).

/** What was sent is not valid; the message says what to change. */
class BadRequestError extends Schema.TaggedError<
  BadRequestError,
  { readonly brand: unique symbol }
>()("BadRequestError", { message: Schema.String }, { httpApiStatus: 400 }) {
  readonly status = 400;
}

/** Nobody is signed in, or a machine sent the wrong secret. */
class UnauthorizedError extends Schema.TaggedError<
  UnauthorizedError,
  { readonly brand: unique symbol }
>()("UnauthorizedError", { message: Schema.String }, { httpApiStatus: 401 }) {
  readonly status = 401;
}

/** Signed in, but not as the owner. */
class ForbiddenError extends Schema.TaggedError<
  ForbiddenError,
  { readonly brand: unique symbol }
>()("ForbiddenError", { message: Schema.String }, { httpApiStatus: 403 }) {
  readonly status = 403;
}

/** No such thing. */
class NotFoundError extends Schema.TaggedError<NotFoundError, { readonly brand: unique symbol }>()(
  "NotFoundError",
  { message: Schema.String },
  { httpApiStatus: 404 },
) {
  readonly status = 404;
}

/** It can't be done as things are now, e.g. an id that is taken. */
class ConflictError extends Schema.TaggedError<ConflictError, { readonly brand: unique symbol }>()(
  "ConflictError",
  { message: Schema.String },
  { httpApiStatus: 409 },
) {
  readonly status = 409;
}

/** The API's own fault: the database, the PDF renderer or its configuration. */
class InternalError extends Schema.TaggedError<InternalError, { readonly brand: unique symbol }>()(
  "InternalError",
  { message: Schema.String },
  { httpApiStatus: 500 },
) {
  readonly status = 500;
}

/** Another service failed: a job board, the cache purge, the scoring model. */
class UpstreamError extends Schema.TaggedError<UpstreamError, { readonly brand: unique symbol }>()(
  "UpstreamError",
  { message: Schema.String },
  { httpApiStatus: 502 },
) {
  readonly status = 502;
}

/** Too busy or not there right now; the same request may work later. */
class UnavailableError extends Schema.TaggedError<
  UnavailableError,
  { readonly brand: unique symbol }
>()("UnavailableError", { message: Schema.String }, { httpApiStatus: 503 }) {
  readonly status = 503;
}

// ── Text failures ────────────────────────────────────────────────────────────
// The public files, PDFs, sign-in and machine routes answer a failure as plain
// text, today and after the move.

/** The failure as its message in plain text, under the same status. */
function asText<E extends { readonly message: string }, S extends Schema.Codec<E, unknown>>(
  error: S & (new (props: { readonly message: string }) => E),
  status: number,
) {
  return Schema.String.pipe(
    Schema.decodeTo(
      Schema.toType(error),
      SchemaTransformation.transform({
        decode: (message: string) => new error({ message }),
        encode: (failure: E) => failure.message,
      }),
    ),
    HttpApiSchema.status(status),
    HttpApiSchema.asText(),
  );
}

const BadRequestText = asText(BadRequestError, 400);
const UnauthorizedText = asText(UnauthorizedError, 401);
const ForbiddenText = asText(ForbiddenError, 403);
const NotFoundText = asText(NotFoundError, 404);
const ConflictText = asText(ConflictError, 409);
const InternalText = asText(InternalError, 500);
const UpstreamText = asText(UpstreamError, 502);
const UnavailableText = asText(UnavailableError, 503);

// ── Admission ────────────────────────────────────────────────────────────────
// What the site refuses before the API sees it (src/server/request-admission.ts
// in web): `{ code }`, without a tag or a message.

/** The site refused a request before it reached the API. */
class AdmissionError extends Schema.TaggedError<
  AdmissionError,
  { readonly brand: unique symbol }
>()("AdmissionError", {
  code: Schema.Literals([
    "ORIGIN_DENIED",
    "BAD_BODY",
    "BODY_TOO_LARGE",
    "RATE_LIMITED",
    "RATE_LIMIT_UNAVAILABLE",
  ]),
}) {
  /**
   * Not `status`: 403 here says nothing about the session, and the browser
   * would drop what it holds on one.
   */
  get httpStatus(): number {
    return ADMISSION[this.code].status;
  }

  override get message(): string {
    return ADMISSION[this.code].message;
  }
}

function admission<const Code extends AdmissionCode>(code: Code) {
  return Schema.Struct({ code: Schema.Literal(code) }).pipe(
    Schema.decodeTo(
      Schema.toType(AdmissionError),
      SchemaTransformation.transform({
        decode: () => new AdmissionError({ code }),
        encode: () => ({ code }),
      }),
    ),
    HttpApiSchema.status(ADMISSION[code].status),
  );
}

/** What a counted read may be refused with: sign-in and the machine routes. */
const COUNTED = [admission("RATE_LIMITED"), admission("RATE_LIMIT_UNAVAILABLE")] as const;

/** What sending a body adds. */
const BODY = [admission("BAD_BODY"), admission("BODY_TOO_LARGE")] as const;

/** What a browser's write may be refused with. */
const BROWSER_WRITE = [admission("ORIGIN_DENIED"), ...BODY, ...COUNTED] as const;

export {
  ADMISSION,
  AdmissionError,
  BODY,
  BROWSER_WRITE,
  COUNTED,
  BadRequestError,
  BadRequestText,
  UnauthorizedError,
  UnauthorizedText,
  ForbiddenError,
  ForbiddenText,
  NotFoundError,
  NotFoundText,
  ConflictError,
  ConflictText,
  InternalError,
  InternalText,
  UpstreamError,
  UpstreamText,
  UnavailableError,
  UnavailableText,
};
export type { AdmissionCode };
