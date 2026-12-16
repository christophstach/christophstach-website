import "server-only";
import { Effect } from "effect";
import { getRequestEvent } from "@solidjs/web";
import { env } from "virtual:solid-env/server";
import type { AdminUser } from "../data/admin-user";
import { ForbiddenError, UnauthorizedError } from "./effect/errors";
import { runServerEffect } from "./effect/runtime";
import { readSessionEffect } from "./session";

/** The signed-in admin user for the current or provided request, or undefined. */
function getOptionalUserEffect(request?: Request): Effect.Effect<AdminUser | undefined> {
  return Effect.gen(function* () {
    const from = request ?? getRequestEvent()?.request;

    if (from === undefined) {
      return undefined;
    }

    return yield* readSessionEffect(from);
  });
}

/**
 * The signed-in admin user, failing with `UnauthorizedError` (401) if absent
 * or `ForbiddenError` (403) if the session does not belong to the admin owner.
 * Every admin server function and admin endpoint calls it first: the page guard
 * doesn't cover them.
 */
function requireUserEffect(
  request?: Request,
): Effect.Effect<AdminUser, UnauthorizedError | ForbiddenError> {
  return Effect.gen(function* () {
    const user = yield* getOptionalUserEffect(request);

    if (user === undefined) {
      return yield* new UnauthorizedError({ message: "Sign in to use the admin." });
    }

    if (user.githubId !== env.ADMIN_GITHUB_USER_ID) {
      return yield* new ForbiddenError({
        message: "This account is not allowed to use the admin.",
      });
    }

    return user;
  });
}

/**
 * The signed-in admin user, or a 401/403 HttpError. Every admin server function
 * and admin endpoint calls it first: the page guard doesn't cover them.
 */
async function requireUser(request?: Request): Promise<AdminUser> {
  return runServerEffect(requireUserEffect(request));
}

export { getOptionalUserEffect, requireUser, requireUserEffect };
