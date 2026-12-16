/**
 * Signs out of the admin: the session cookie is cleared on the response. A
 * server function called directly; the caller navigates away afterwards.
 */
export async function signOut(): Promise<void> {
  "use server";

  const admin = await import("../../server/sign-out");

  await admin.signOut();
}
