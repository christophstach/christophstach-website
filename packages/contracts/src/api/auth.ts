import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import { DEV_SIGN_IN_PATH, GOOGLE_SIGN_IN_PATH } from "../data/endpoints.ts";
import { BROWSER_WRITE, COUNTED, InternalText, NotFoundText, UnavailableError } from "../errors.ts";
import { AdminUserSchema } from "../schemas/answers.ts";
import { CallerOf, SetsCookies, redirect } from "./shared.ts";

// Better Auth answers the paths under /api/auth itself, cookies and redirects
// included; the API hands it the request and its answer back untouched. These
// are the ones this site uses. The others it brings are in `UNUSED_AUTH_PATHS`.

/** How Better Auth says no: its own words and code, both optional. */
const AuthFailureSchema = Schema.Struct({
  message: Schema.optionalKey(Schema.String),
  code: Schema.optionalKey(Schema.String),
});

const AUTH_FAILURES = [
  AuthFailureSchema.pipe(HttpApiSchema.status(400)),
  AuthFailureSchema.pipe(HttpApiSchema.status(401)),
  AuthFailureSchema.pipe(HttpApiSchema.status(403)),
  AuthFailureSchema.pipe(HttpApiSchema.status(404)),
  AuthFailureSchema.pipe(HttpApiSchema.status(500)),
] as const;

class Auth extends HttpApiGroup.make("auth").add(
  /** The link on the login page: on to Google, with the state cookie. */
  HttpApiEndpoint.get("googleSignIn", GOOGLE_SIGN_IN_PATH, {
    success: redirect(302),
    error: [InternalText, ...COUNTED],
  }).annotate(SetsCookies, true),
  /** Signs in without Google, on the local dev server only; 404 anywhere else. */
  HttpApiEndpoint.get("devSignIn", DEV_SIGN_IN_PATH, {
    success: redirect(302),
    error: [NotFoundText, InternalText],
  }).annotate(SetsCookies, true),
  /**
   * Where Google sends the browser back: on to the admin with the session
   * cookies, or to the login page with `?error=`.
   */
  HttpApiEndpoint.get("googleCallback", "/api/auth/callback/google", {
    query: {
      code: Schema.optionalKey(Schema.String),
      state: Schema.optionalKey(Schema.String),
      error: Schema.optionalKey(Schema.String),
      error_description: Schema.optionalKey(Schema.String),
    },
    success: redirect(302),
    error: [InternalText, ...COUNTED],
  }).annotate(SetsCookies, true),
  /** The same start as `googleSignIn`, for a script: answers Google's address. */
  HttpApiEndpoint.post("signInSocial", "/api/auth/sign-in/social", {
    payload: Schema.Struct({
      provider: Schema.Literal("google"),
      callbackURL: Schema.optionalKey(Schema.String),
      errorCallbackURL: Schema.optionalKey(Schema.String),
    }),
    success: Schema.Struct({ url: Schema.NonEmptyString, redirect: Schema.Boolean }),
    error: [...AUTH_FAILURES, ...BROWSER_WRITE],
  }).annotate(SetsCookies, true),
  /** Ends the session; the answer clears its cookies, also when there was none. */
  HttpApiEndpoint.post("signOut", "/api/auth/sign-out", {
    success: Schema.Struct({ success: Schema.Boolean }),
    error: [...AUTH_FAILURES, ...BROWSER_WRITE],
  }).annotate(SetsCookies, true),
  /** Where a sign-in ends whose state is lost: Better Auth's own page. */
  HttpApiEndpoint.get("signInError", "/api/auth/error", {
    query: {
      error: Schema.optionalKey(Schema.String),
      error_description: Schema.optionalKey(Schema.String),
    },
    success: [
      Schema.String.pipe(HttpApiSchema.asText({ contentType: "text/html" })),
      redirect(302),
    ],
    error: [InternalText, ...COUNTED],
  }),
  /**
   * Whose session this is, for the site's page guard; null for nobody's and for another
   * account's, and a 503 if it can't be looked up.
   */
  HttpApiEndpoint.get("session", "/api/admin/session", {
    success: Schema.NullOr(AdminUserSchema),
    error: UnavailableError,
  }).annotate(CallerOf, "site"),
) {}

/**
 * What Better Auth would answer too, and nothing here calls: accounts by
 * password, account linking, listing sessions, token access. A path is in the
 * contract or in this list; a test holds the installed version to that.
 */
const UNUSED_AUTH_PATHS = [
  "/account-info",
  "/change-email",
  "/change-password",
  "/delete-user",
  "/delete-user/callback",
  "/get-access-token",
  "/get-session",
  "/link-social",
  "/list-accounts",
  "/list-sessions",
  "/ok",
  "/refresh-token",
  "/request-password-reset",
  "/reset-password",
  "/reset-password/:token",
  "/revoke-other-sessions",
  "/revoke-session",
  "/revoke-sessions",
  "/send-verification-email",
  "/sign-in/email",
  "/sign-up/email",
  "/unlink-account",
  "/update-session",
  "/update-user",
  "/verify-email",
  "/verify-password",
] as const;

export { Auth, AuthFailureSchema, UNUSED_AUTH_PATHS };
