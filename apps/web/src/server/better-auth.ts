import "server-only";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { env } from "./env";
import { authAccounts, authSessions, authUsers, authVerifications } from "../../server/db/schema";
import type { DatabaseClient } from "./db";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export function primaryAuthSecret(): string {
  const first = env.SESSION_SECRET.split(",")
    .map((secret) => secret.trim())
    .find((secret) => secret !== "");

  if (first === undefined) {
    throw new Error("SESSION_SECRET is empty.");
  }

  return first;
}

export function createAuth(db: DatabaseClient, baseURL: string) {
  const useSecureCookies = baseURL.startsWith("https://");

  return betterAuth({
    baseURL,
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
        mapProfileToUser: (profile) => ({
          githubId: profile.id,
          githubLogin: profile.login,
        }),
      },
    },
    user: {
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
            const rawGithubId: unknown = Reflect.get(user, "githubId");

            if (rawGithubId !== env.ADMIN_GITHUB_USER_ID) {
              throw new APIError("FORBIDDEN", {
                message: "This GitHub account does not have access to the admin.",
              });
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

export type AuthInstance = ReturnType<typeof createAuth>;
