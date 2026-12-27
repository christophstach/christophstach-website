// The admin's cover letter writes, prints and page checks, as server
// functions. Arguments are typed for the caller and checked against the contract on the way to the API.
import type { CoverLetter } from "../../data/cover-letters";
import { defineQuery } from "../query";
import { adminAction } from "./mutation";

export const saveAdminLetter = adminAction(
  "letter.save",
  async (letter: CoverLetter, options: { create: boolean }): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) =>
      api.adminWrites.saveLetter({ params: { id: letter.id }, query: options, payload: letter }),
    );
  },
);

export const deleteAdminLetter = adminAction("letter.delete", async (id: string): Promise<void> => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  await callApi((api) => api.adminWrites.deleteLetter({ params: { id } }));
});

/** How full each page of the letter's PDF is. Runs Chrome, so not a query. */
export async function checkAdminLetterPages(id: string) {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) => api.adminWrites.checkLetterPages({ params: { id } }));
}

/** A letter as /admin/cover-letter-print/<id> prints it. */
export const adminLetterPrintQuery = defineQuery("admin-cover-letter-print", async (id: string) => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) => api.adminReads.letterPrint({ params: { id } }));
});
