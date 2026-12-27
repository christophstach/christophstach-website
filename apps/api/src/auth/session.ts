import { isAPIError } from "better-auth/api";
import { makeSignature } from "better-auth/crypto";
import { Effect } from "effect";
import { authSessions, authUsers } from "../../server/db/schema.ts";
import { SESSION_COOKIES } from "@christophstach/contracts/lib/cookies";
import type { AdminUser } from "@christophstach/contracts/data/admin-user";
import { env } from "../env.ts";
import { createAuthEffect, primaryAuthSecret } from "./better-auth.ts";
import { connect } from "../db.ts";
import { databaseFailure } from "../effect/db.ts";
import { ConfigError, ServiceUnavailableError } from "../effect/errors.ts";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

function sessionCookieName(url: URL): string {
  const [plain, secure] = SESSION_COOKIES;

  return url.protocol === "https:" ? secure : plain;
}

function readGithubId(user: unknown): number | undefined {
  if (typeof user !== "object" || user === null) {
    return undefined;
  }

  const raw: unknown = Reflect.get(user, "githubId");
  return typeof raw === "number" && Number.isInteger(raw) ? raw : undefined;
}

function readGithubLogin(user: unknown, fallbackName: string): string {
  if (typeof user === "object" && user !== null) {
    const raw: unknown = Reflect.get(user, "githubLogin");
    if (typeof raw === "string" && raw.trim() !== "") {
      return raw;
    }
  }

  return fallbackName;
}

/**
 * Why a session couldn't be read. Not the cause itself: Drizzle's words quote the
 * query's parameters, the session's token among them.
 */
function unreadable(cause: unknown): ServiceUnavailableError {
  return new ServiceUnavailableError({
    message: "The admin can't check who is signed in right now. Try again in a moment.",
    cause,
  });
}

/** Better Auth says "unauthorized" itself where a session ends while it's being read. */
function isSignedOut(error: unknown): boolean {
  return isAPIError(error) && error.statusCode === 401;
}

/**
 * The signed-in admin user of a request, or undefined for nobody and for another
 * account. A lookup that fails says nothing about the session, so it's a failure
 * of its own (503): read as "not signed in", it would end the session in the browser.
 */
const readSessionEffect = Effect.fn("auth.readSession")((
  request: Request,
): Effect.Effect<AdminUser | undefined, ServiceUnavailableError> => {
  return Effect.gen(function* () {
    const cookieHeader = request.headers.get("cookie");
    if (cookieHeader === null || !cookieHeader.includes("better-auth.session_token")) {
      return undefined;
    }

    const db = yield* Effect.tryPromise({ try: connect, catch: unreadable });
    const auth = yield* createAuthEffect(db, new URL(request.url).origin);
    const session = yield* Effect.tryPromise({
      try: async () => {
        try {
          return await auth.api.getSession({ headers: request.headers });
        } catch (error) {
          if (isSignedOut(error)) {
            return null;
          }

          throw error;
        }
      },
      catch: unreadable,
    });

    if (session === null) {
      return undefined;
    }

    const githubId = readGithubId(session.user);
    if (githubId !== env.ADMIN_GITHUB_USER_ID) {
      return undefined;
    }

    return {
      githubId,
      login: readGithubLogin(session.user, session.user.name),
      avatarUrl: session.user.image ?? "",
    };
  }).pipe(
    // Whoever asked is told to try again; only this says why.
    Effect.tapError(({ cause }) =>
      Effect.logWarning("Session lookup failed.", databaseFailure(cause)),
    ),
  );
});

/**
 * Persists a Better Auth session for the admin owner in D1 and returns the signed
 * Set-Cookie header. Used by local dev sign-in (`/auth/dev`) and the server's
 * own headless Chrome PDF renderer (`page-check-job.ts`).
 */
const writeSessionEffect = Effect.fn("auth.writeSession")(function* (
  request: Request,
  user: AdminUser,
): Effect.fn.Return<string[], ConfigError> {
  const secret = yield* Effect.try({
    try: primaryAuthSecret,
    catch: (cause) => new ConfigError({ message: "SESSION_SECRET is empty.", cause }),
  });
  const db = yield* Effect.tryPromise({
    try: connect,
    catch: (cause) => new ConfigError({ message: "Could not access D1 binding DB.", cause }),
  });
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_MAX_AGE_SECONDS * 1000);
  const userId = `admin-${String(user.githubId)}`;
  const token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
  const sessionId = crypto.randomUUID();

  yield* Effect.tryPromise({
    try: () =>
      db
        .insert(authUsers)
        .values({
          id: userId,
          name: user.login,
          email: `${user.login}@users.noreply.github.com`,
          emailVerified: true,
          image: user.avatarUrl || null,
          githubId: user.githubId,
          githubLogin: user.login,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: authUsers.id,
          set: {
            name: user.login,
            image: user.avatarUrl || null,
            githubId: user.githubId,
            githubLogin: user.login,
            updatedAt: now,
          },
        }),
    catch: (cause) => new ConfigError({ message: "Could not persist admin auth user.", cause }),
  });

  yield* Effect.tryPromise({
    try: () =>
      db.insert(authSessions).values({
        id: sessionId,
        token,
        userId,
        expiresAt,
        createdAt: now,
        updatedAt: now,
      }),
    catch: (cause) => new ConfigError({ message: "Could not persist admin auth session.", cause }),
  });

  const signature = yield* Effect.tryPromise({
    try: () => makeSignature(token, secret),
    catch: (cause) => new ConfigError({ message: "Could not sign session token.", cause }),
  });
  const url = new URL(request.url);
  const name = sessionCookieName(url);
  const value = encodeURIComponent(`${token}.${signature}`);
  const secure = url.protocol === "https:" ? "; Secure" : "";

  return [
    `${name}=${value}; Path=/; Max-Age=${String(SESSION_MAX_AGE_SECONDS)}; HttpOnly${secure}; SameSite=Lax`,
  ];
});

/**
 * An admin session cookie, `name=value`, for the server's own Chrome to print
 * admin pages when no visitor's session is at hand (the scheduled page check).
 * Never send it to a client.
 */
const serverSessionCookieEffect = Effect.fn("auth.serverSessionCookie")(function* (
  request: Request,
  user: AdminUser,
): Effect.fn.Return<string, ConfigError> {
  const [cookie] = yield* writeSessionEffect(request, user);
  const pair = cookie?.split(";")[0];

  if (pair === undefined || pair === "") {
    return yield* new ConfigError({ message: "Sealing the session made no cookie." });
  }

  return pair;
});

/** The Set-Cookie headers that sign out via Better Auth. */
const clearSessionEffect = Effect.fn("auth.clearSession")((
  request: Request,
): Effect.Effect<string[]> => {
  return Effect.gen(function* () {
    const db = yield* Effect.tryPromise({
      try: connect,
      catch: () => {},
    });
    const origin = new URL(request.url).origin;
    const auth = yield* createAuthEffect(db, origin);
    const response = yield* Effect.tryPromise({
      try: () => auth.api.signOut({ headers: request.headers, asResponse: true }),
      catch: () => {},
    });

    const cookies = response.headers.getSetCookie();
    if (cookies.length > 0) {
      return cookies;
    }

    const url = new URL(request.url);
    const name = sessionCookieName(url);
    const secure = url.protocol === "https:" ? "; Secure" : "";
    return [`${name}=; Path=/; Max-Age=0; HttpOnly${secure}; SameSite=Lax`];
  }).pipe(
    Effect.orElseSucceed(() => {
      const url = new URL(request.url);
      const name = sessionCookieName(url);
      const secure = url.protocol === "https:" ? "; Secure" : "";
      return [`${name}=; Path=/; Max-Age=0; HttpOnly${secure}; SameSite=Lax`];
    }),
  );
});

export { clearSessionEffect, readSessionEffect, serverSessionCookieEffect, writeSessionEffect };
