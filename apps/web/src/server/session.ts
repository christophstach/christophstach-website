import "server-only";
import { makeSignature } from "better-auth/crypto";
import { Effect } from "effect";
import { authSessions, authUsers } from "../../server/db/schema";
import type { AdminUser } from "../data/admin-user";
import { env } from "./env";
import { createAuth, primaryAuthSecret } from "./better-auth";
import { connect } from "./db";
import { ConfigError } from "./effect/errors";
import { runServerEffect } from "./effect/runtime";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

function sessionCookieName(url: URL): string {
  return url.protocol === "https:"
    ? "__Secure-better-auth.session_token"
    : "better-auth.session_token";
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

/** The signed-in admin user of a request, or undefined. */
function readSessionEffect(request: Request): Effect.Effect<AdminUser | undefined> {
  return Effect.gen(function* () {
    const cookieHeader = request.headers.get("cookie");
    if (cookieHeader === null || !cookieHeader.includes("better-auth.session_token")) {
      return undefined;
    }

    const db = yield* Effect.tryPromise({
      try: connect,
      catch: () => {},
    });
    const origin = new URL(request.url).origin;
    const auth = createAuth(db, origin);
    const session = yield* Effect.tryPromise({
      try: () => auth.api.getSession({ headers: request.headers }),
      catch: () => {},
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
  }).pipe(Effect.orElseSucceed((): AdminUser | undefined => undefined));
}

/**
 * Persists a Better Auth session for the admin owner in D1 and returns the signed
 * Set-Cookie header. Used by local dev sign-in (`/auth/dev`) and the server's
 * own headless Chrome PDF renderer (`page-check-job.ts`).
 */
function writeSessionEffect(
  request: Request,
  user: AdminUser,
): Effect.Effect<string[], ConfigError> {
  return Effect.gen(function* () {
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
      catch: (cause) =>
        new ConfigError({ message: "Could not persist admin auth session.", cause }),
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
}

/**
 * An admin session cookie, `name=value`, for the server's own Chrome to print
 * admin pages when no visitor's session is at hand (the scheduled page check).
 * Never send it to a client.
 */
function serverSessionCookieEffect(
  request: Request,
  user: AdminUser,
): Effect.Effect<string, ConfigError> {
  return Effect.gen(function* () {
    const [cookie] = yield* writeSessionEffect(request, user);
    const pair = cookie?.split(";")[0];

    if (pair === undefined || pair === "") {
      return yield* new ConfigError({ message: "Sealing the session made no cookie." });
    }

    return pair;
  });
}

/** The Set-Cookie headers that sign out via Better Auth. */
function clearSessionEffect(request: Request): Effect.Effect<string[]> {
  return Effect.gen(function* () {
    const db = yield* Effect.tryPromise({
      try: connect,
      catch: () => {},
    });
    const origin = new URL(request.url).origin;
    const auth = createAuth(db, origin);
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
}

async function readAdminUser(request: Request): Promise<AdminUser | undefined> {
  return runServerEffect(readSessionEffect(request));
}

async function signInCookies(request: Request, user: AdminUser): Promise<string[]> {
  return runServerEffect(writeSessionEffect(request, user));
}

async function serverSessionCookie(request: Request, user: AdminUser): Promise<string> {
  return runServerEffect(serverSessionCookieEffect(request, user));
}

async function signOutCookies(request: Request): Promise<string[]> {
  return runServerEffect(clearSessionEffect(request));
}

export {
  clearSessionEffect,
  readAdminUser,
  readSessionEffect,
  serverSessionCookie,
  serverSessionCookieEffect,
  signInCookies,
  signOutCookies,
  writeSessionEffect,
};
