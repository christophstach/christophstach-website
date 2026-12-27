import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { Effect, Option, Schema } from "effect";
import { env } from "../env.ts";
import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
} from "../../server/db/schema.ts";
import type { DatabaseClient } from "../db.ts";
import { databaseFailure } from "../effect/db.ts";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

const NOT_THE_OWNER = "This Google account does not have access to the admin.";

/** Google's word that the account owns its address; without it, the address proves nothing. */
const decodeVerifiedProfile = Schema.decodeUnknownOption(
  Schema.Struct({ email: Schema.String, email_verified: Schema.Literal(true) }),
);

function isOwnerEmail(email: string | undefined): boolean {
  return email?.toLowerCase() === env.ADMIN_GOOGLE_EMAIL;
}

export function primaryAuthSecret(): string {
  const first = env.SESSION_SECRET.split(",")
    .map((secret) => secret.trim())
    .find((secret) => secret !== "");

  if (first === undefined) {
    throw new Error("SESSION_SECRET is empty.");
  }

  return first;
}

/**
 * What Better Auth logs, in codes. Its own logger prints the error, and Drizzle's quotes the
 * query's parameters: the session's token.
 */
const libraryLog = Effect.map(
  Effect.context(),
  (context) =>
    (level: "debug" | "info" | "warn" | "error", ...given: readonly unknown[]): void => {
      if (level === "error") {
        const error = given.find((part) => part instanceof Error);

        Effect.runSyncWith(context)(
          Effect.logWarning("Sign-in library failed.", error && databaseFailure(error)),
        );
      }
    },
);

/** Better Auth for one request, at the origin the visitor sees. */
export function createAuthEffect(db: DatabaseClient, baseURL: string) {
  return Effect.map(libraryLog, (log) => makeAuth(db, baseURL, log));
}

function makeAuth(db: DatabaseClient, baseURL: string, log: Effect.Success<typeof libraryLog>) {
  const useSecureCookies = baseURL.startsWith("https://");

  return betterAuth({
    baseURL,
    logger: { log },
    basePath: "/api/auth",
    secret: primaryAuthSecret(),
    database: drizzleAdapter(db, {
      provider: "sqlite",
      transaction: false,
      schema: {
        user: authUsers,
        session: authSessions,
        account: authAccounts,
        verification: authVerifications,
      },
    }),
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        prompt: "select_account",
        // The server's own sessions may have made the user first, without a name or picture.
        overrideUserInfoOnSignIn: true,
      },
    },
    user: {
      // Runs before a user is created or linked and on every later sign-in.
      validateUserInfo: ({ source }) => {
        const profile =
          source.oauth?.providerId === "google"
            ? Option.getOrUndefined(decodeVerifiedProfile(source.oauth.profile))
            : undefined;

        return isOwnerEmail(profile?.email)
          ? undefined
          : { error: "forbidden", errorDescription: NOT_THE_OWNER };
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (!isOwnerEmail(user.email)) {
              throw new APIError("FORBIDDEN", { message: NOT_THE_OWNER });
            }

            return { data: user };
          },
        },
      },
    },
    session: {
      expiresIn: SESSION_MAX_AGE_SECONDS,
      cookieCache: {
        enabled: true,
        maxAge: 300,
      },
    },
    advanced: {
      useSecureCookies,
    },
  });
}
