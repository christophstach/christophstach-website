import "server-only";
import { respond } from "@solidjs/web";
import { endApiSession } from "./private-api";

// The body of the admin's sign-out server function (src/lib/admin/session.ts),
// which imports this module dynamically.

/**
 * Ends the session. What it returns carries the cookies' end, so the server function has to
 * return it: only a returned envelope's headers reach the browser.
 */
export async function signOut(): Promise<boolean> {
  const headers = new Headers();

  for (const cookie of await endApiSession()) {
    headers.append("Set-Cookie", cookie);
  }

  return respond(true, { headers });
}
