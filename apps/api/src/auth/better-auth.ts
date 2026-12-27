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

const decodeGithubProfile = Schema.decodeUnknownOption(
  Schema.Struct({ id: Schema.Int, login: Schema.String }),
);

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
  // Better Auth drops `input: false` fields from a provider's profile before it
  // creates the user, so the create hook takes them from here. Every request
  // makes its own auth, so this never outlives one callback.
  let owner: { githubId: number; githubLogin: string } | undefined;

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
      github: {
        clientId: env.GITHUB_CLIENT_ID,
        clientSecret: env.GITHUB_CLIENT_SECRET,
      },
    },
    user: {
      // Runs before a user is created or linked and on every later sign-in.
      validateUserInfo: ({ source }) => {
        const profile =
          source.oauth?.providerId === "github"
            ? Option.getOrUndefined(decodeGithubProfile(source.oauth.profile))
            : undefined;

        if (profile?.id !== env.ADMIN_GITHUB_USER_ID) {
          return {
            error: "forbidden",
            errorDescription: "This GitHub account does not have access to the admin.",
          };
        }

        owner = { githubId: profile.id, githubLogin: profile.login };
        return undefined;
      },
      additionalFields: {
        githubId: {
          type: "number",
          required: false,
          input: false,
        },
        githubLogin: {
          type: "string",
          required: false,
          input: false,
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (owner === undefined) {
              throw new APIError("FORBIDDEN", {
                message: "This GitHub account does not have access to the admin.",
              });
            }

            return { data: { ...user, ...owner } };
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
