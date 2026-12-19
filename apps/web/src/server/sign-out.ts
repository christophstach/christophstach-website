import "server-only";
import { Effect } from "effect";
import { getRequestEvent, respond } from "@solidjs/web";
import { runServerEffect } from "./effect/runtime";
import { clearSessionEffect } from "./session";

// The body of the admin's sign-out server function (src/lib/admin/session.ts),
// which imports this module dynamically.

/** Clears the Better Auth session and returns the Set-Cookie headers to attach. */
function signOutEffect(): Effect.Effect<string[]> {
  return Effect.gen(function* () {
    const event = getRequestEvent();

    if (event === undefined) {
      return [];
    }

    return yield* clearSessionEffect(event.request);
  });
}

/** Clears the session cookie on the current server-function response. */
async function signOut(): Promise<void> {
  const cookies = await runServerEffect(signOutEffect());

  if (cookies.length === 0) {
    return;
  }

  const headers = new Headers();
  for (const cookie of cookies) {
    headers.append("Set-Cookie", cookie);
  }

  respond(undefined, { headers });
}

export { signOut, signOutEffect };
