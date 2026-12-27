import { Effect } from "effect";
import { paths } from "@christophstach/contracts/lib/paths";
import { connect } from "../db.ts";
import { Deployment } from "../deployment.ts";
import { ConfigError, NotFoundError } from "../effect/errors.ts";
import { env } from "../env.ts";
import { createAuthEffect } from "./better-auth.ts";
import { clearSessionEffect, writeSessionEffect } from "./session.ts";

// Sign-in and sign-out as whole answers. Their cookies are separate Set-Cookie
// headers, so an answer is passed on as it is, never rebuilt. The request has to
// keep its public URL: its origin decides the cookies' names and the callback.

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function authEffect(request: Request) {
  return Effect.flatMap(
    Effect.tryPromise({
      try: connect,
      catch: (cause) => new ConfigError({ message: "Could not access D1 binding DB.", cause }),
    }),
    (db) => createAuthEffect(db, new URL(request.url).origin),
  );
}

/** Hands an `/api/auth/*` request to Better Auth. */
export const betterAuthEffect = Effect.fn("auth.betterAuth")(function* (
  request: Request,
): Effect.fn.Return<Response, ConfigError> {
  const auth = yield* authEffect(request);

  return yield* Effect.tryPromise({
    try: () => auth.handler(request),
    catch: (cause) => new ConfigError({ message: "Better Auth handler failed.", cause }),
  });
});

/**
 * Signs out through Better Auth. Where that fails, the answer still clears the
 * browser's cookies. A refusal (4xx, e.g. another site's origin) stays one.
 */
export const signOutEffect = Effect.fn("auth.signOut")(function* (
  request: Request,
): Effect.fn.Return<Response> {
  const answer = yield* Effect.orElseSucceed(betterAuthEffect(request), () => undefined);

  if (answer !== undefined && answer.status < 500) {
    return answer;
  }

  const headers = new Headers();
  for (const cookie of yield* clearSessionEffect(request)) {
    headers.append("Set-Cookie", cookie);
  }

  return Response.json({ success: true }, { headers });
});

/**
 * Initiates Better Auth's GitHub OAuth sign-in flow from a plain GET link
 * (`/auth/github`), redirecting the browser to GitHub with Better Auth's state
 * cookie attached.
 */
export const githubSignInEffect = Effect.fn("auth.githubSignIn")(function* (
  request: Request,
): Effect.fn.Return<Response, ConfigError> {
  const url = new URL(request.url);
  const auth = yield* authEffect(request);
  const result = yield* Effect.tryPromise({
    try: () =>
      auth.api.signInSocial({
        body: {
          provider: "github",
          callbackURL: paths.admin(),
          // Better Auth appends its own error code, "forbidden" for another account.
          errorCallbackURL: paths.login(),
        },
        headers: request.headers,
        asResponse: true,
      }),
    catch: (cause) => new ConfigError({ message: "Could not start GitHub OAuth.", cause }),
  });

  const headers = new Headers();
  for (const cookie of result.headers.getSetCookie()) {
    headers.append("Set-Cookie", cookie);
  }

  const payload: unknown = yield* Effect.tryPromise({
    try: () => result.json(),
    catch: () => {},
  }).pipe(Effect.orElseSucceed(() => {}));

  const redirectUrl =
    typeof payload === "object" &&
    payload !== null &&
    typeof Reflect.get(payload, "url") === "string"
      ? String(Reflect.get(payload, "url"))
      : new URL(paths.login({ error: "oauth" }), url).href;

  headers.set("Location", redirectUrl);
  return new Response(undefined, { status: 302, headers });
});

/**
 * Local development only: signs in as the admin owner without GitHub by writing
 * a Better Auth session into local D1. Answers 404 anywhere else.
 */
export const devSignInEffect = Effect.fn("auth.devSignIn")(function* (
  request: Request,
): Effect.fn.Return<Response, NotFoundError | ConfigError, Deployment> {
  const url = new URL(request.url);
  const { dev } = yield* Deployment;

  if (!dev || !LOCAL_HOSTS.has(url.hostname)) {
    return yield* new NotFoundError({ message: "Not found" });
  }

  const session = yield* writeSessionEffect(request, {
    githubId: env.ADMIN_GITHUB_USER_ID,
    login: "local-dev",
    avatarUrl: `https://avatars.githubusercontent.com/u/${String(env.ADMIN_GITHUB_USER_ID)}`,
  });
  const headers = new Headers({ Location: new URL(paths.admin(), url).href });

  for (const cookie of session) {
    headers.append("Set-Cookie", cookie);
  }

  return new Response(undefined, { status: 302, headers });
});
