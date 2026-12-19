import "server-only";
import { Effect } from "effect";
import { env } from "../env";
import { paths } from "../../lib/paths";
import { createAuth } from "../better-auth";
import { connect } from "../db";
import { ConfigError, NotFoundError, runApiEffect } from "../effect";
import { writeSessionEffect } from "../session";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Delegates `/api/auth/*` requests to Better Auth backed by D1 + Drizzle. */
export function handleBetterAuth(request: Request): Promise<Response> {
  return runApiEffect(
    Effect.gen(function* () {
      const db = yield* Effect.tryPromise({
        try: connect,
        catch: (cause) => new ConfigError({ message: "Could not access D1 binding DB.", cause }),
      });
      const auth = createAuth(db, new URL(request.url).origin);

      return yield* Effect.tryPromise({
        try: () => auth.handler(request),
        catch: (cause) => new ConfigError({ message: "Better Auth handler failed.", cause }),
      });
    }),
  );
}

/**
 * Initiates Better Auth's GitHub OAuth sign-in flow from a plain GET link
 * (`/auth/github`), redirecting the browser to GitHub with Better Auth's state
 * cookie attached.
 */
export function handleGithubSignIn(request: Request): Promise<Response> {
  return runApiEffect(
    Effect.gen(function* () {
      const url = new URL(request.url);
      const db = yield* Effect.tryPromise({
        try: connect,
        catch: (cause) => new ConfigError({ message: "Could not access D1 binding DB.", cause }),
      });
      const auth = createAuth(db, url.origin);
      const result = yield* Effect.tryPromise({
        try: () =>
          auth.api.signInSocial({
            body: {
              provider: "github",
              callbackURL: paths.admin(),
              errorCallbackURL: paths.login({ error: "oauth" }),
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
    }),
  );
}

/**
 * Local development only: signs in as the admin owner without GitHub by writing
 * a Better Auth session into local D1. Answers 404 in production builds.
 */
export function handleDevSignIn(request: Request): Promise<Response> {
  return runApiEffect(
    Effect.gen(function* () {
      const url = new URL(request.url);

      if (!import.meta.env.DEV || !LOCAL_HOSTS.has(url.hostname)) {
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
    }),
  );
}
