import { endSession } from "../query";
import { forgetSecret } from "./collector-secret";

async function clearSession(): Promise<boolean> {
  "use server";

  const admin = await import("../../server/sign-out");

  return admin.signOut();
}

/**
 * Signs out of the admin: the session cookie is cleared on the response, then everything
 * private the browser holds. The caller navigates away afterwards.
 */
export async function signOut(): Promise<void> {
  await clearSession();
  endSession();
  forgetSecret();
}
