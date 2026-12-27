import { Context, Schema } from "effect";
import { HttpApiMiddleware, HttpApiSchema } from "effect/http-api";
import type { AdminUser } from "../data/admin-user.ts";
import {
  BadRequestError,
  ForbiddenError,
  ForbiddenText,
  InternalError,
  UnauthorizedError,
  UnauthorizedText,
  UnavailableError,
  UnavailableText,
} from "../errors.ts";

// ── What an endpoint says beside its schemas ─────────────────────────────────

/** Who calls an operation. The site forwards only what a browser or a machine calls. */
type Caller =
  /** The browser, at its public address. */
  | "browser"
  /** Only the site itself, over the service binding, for a visitor it serves. Never forwarded. */
  | "site"
  /** Something with its own secret: a collector's sender, the schedule. */
  | "machine";

const CallerOf = Context.Reference<Caller>("contracts/Caller", {
  defaultValue: () => "browser",
});

/**
 * Whether an answer may set cookies. `Headers` in a schema hold one value per
 * name, so the cookies themselves can't be part of it: whoever passes such an
 * answer on has to keep every `Set-Cookie` header apart (`getSetCookie()`).
 */
const SetsCookies = Context.Reference<boolean>("contracts/SetsCookies", {
  defaultValue: () => false,
});

// ── Session ──────────────────────────────────────────────────────────────────

/** The owner of this request, once `AdminSession` let it through. */
class CurrentAdmin extends Context.Service<CurrentAdmin, AdminUser>()("contracts/CurrentAdmin") {}

/**
 * Lets only the signed-in owner through, before anything the request sent is read.
 * Unavailable, not unauthorized, when the session can't be looked up: a browser
 * drops all it holds on a 401.
 */
class AdminSession extends HttpApiMiddleware.Service<AdminSession, { provides: CurrentAdmin }>()(
  "contracts/AdminSession",
  { error: [UnauthorizedError, ForbiddenError, UnavailableError] },
) {}

/** The same for private documents, which browsers open as links and which fail in plain text. */
class AdminDocumentSession extends HttpApiMiddleware.Service<
  AdminDocumentSession,
  { provides: CurrentAdmin }
>()("contracts/AdminDocumentSession", {
  error: [UnauthorizedText, ForbiddenText, UnavailableText],
}) {}

/**
 * Turns what doesn't fit a schema into an answer: a request into a 400 that
 * says why, the API's own answer into a 500 that says nothing.
 */
class SchemaFailures extends HttpApiMiddleware.Service<SchemaFailures>()(
  "contracts/SchemaFailures",
  { error: [BadRequestError, InternalError] },
) {}

// ── Answers ──────────────────────────────────────────────────────────────────

/** A redirect; `location` is absolute or a path of this site. */
function redirect(status: 301 | 302) {
  return HttpApiSchema.WithHeaders(HttpApiSchema.Empty(status), {
    location: Schema.NonEmptyString,
  });
}

/** The client reads a lone stream whatever its type says; this holds it to a PDF. */
const pdfType = Schema.Literal("application/pdf");

/** A PDF as a stream of bytes. */
const PublicPdf = HttpApiSchema.WithHeaders(
  HttpApiSchema.StreamUint8Array({ contentType: "application/pdf" }),
  { "content-type": pdfType, "content-disposition": Schema.NonEmptyString },
);

/** A PDF only its owner may see; one without the header that keeps it out of caches is no answer. */
const PrivatePdf = HttpApiSchema.WithHeaders(
  HttpApiSchema.StreamUint8Array({ contentType: "application/pdf" }),
  {
    "content-type": pdfType,
    "content-disposition": Schema.NonEmptyString,
    "cache-control": Schema.Literal("private, no-store"),
  },
);

export {
  AdminDocumentSession,
  AdminSession,
  CallerOf,
  CurrentAdmin,
  PrivatePdf,
  PublicPdf,
  SchemaFailures,
  SetsCookies,
  redirect,
};
export type { Caller };
