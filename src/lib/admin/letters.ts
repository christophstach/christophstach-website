// The admin's cover letter writes, prints and page checks, as server
// functions. Arguments are typed for the caller and parsed again on the server.
import type { CoverLetter } from "../../data/cover-letters";
import { query } from "@solidjs/router";
import { adminAction } from "./mutation";

export const saveAdminLetter = adminAction(
  async (letter: CoverLetter, options: { create: boolean }): Promise<void> => {
    "use server";

    const admin = await import("../../server/admin-letters");

    await admin.saveLetter(letter.id, letter, options);
  },
);

export const deleteAdminLetter = adminAction(async (id: string): Promise<void> => {
  "use server";

  const admin = await import("../../server/admin-letters");

  await admin.deleteLetter(id);
});

/** How full each page of the letter's PDF is. Runs Chrome, so not a query. */
export async function checkAdminLetterPages(id: string) {
  "use server";

  const admin = await import("../../server/admin-letters");

  return admin.checkLetterPages(id);
}

/** A letter as /admin/cover-letter-print/<id> prints it. */
export const getAdminLetterPrint = query(async (id: string) => {
  "use server";

  const admin = await import("../../server/admin-letters");

  return admin.printLetter(id);
}, "admin-cover-letter-print");
