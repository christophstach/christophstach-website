import { Effect } from "effect";
import type { AdminUser } from "@christophstach/contracts/data/admin-user";
import {
  ForbiddenError,
  type ServiceUnavailableError,
  UnauthorizedError,
} from "../effect/errors.ts";
import { env } from "../env.ts";
import { readSessionEffect } from "./session.ts";

/**
 * The signed-in owner this request comes from, failing with `UnauthorizedError`
 * (401) if nobody is signed in or `ForbiddenError` (403) if the session isn't the
 * owner's; `ServiceUnavailableError` (503) if nobody can tell. Every private operation goes through it; the page guard protects nothing.
 */
export const requireOwnerEffect = Effect.fn("auth.requireOwner")(function* (
  request: Request | undefined,
): Effect.fn.Return<AdminUser, UnauthorizedError | ForbiddenError | ServiceUnavailableError> {
  const user = request === undefined ? undefined : yield* readSessionEffect(request);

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
