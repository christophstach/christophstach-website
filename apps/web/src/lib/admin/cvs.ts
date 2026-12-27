// The admin's CV writes, prints and page checks, as server functions.
// Arguments are typed for the caller and checked against the contract on the way to the API.
import type { CvLayout } from "../../data/cv-print-layout";
import type { Cv } from "../../data/cvs";
import { defineQuery } from "../query";
import { adminAction } from "./mutation";

/** A CV as the editor saves it. */
type CvInput = Omit<Cv, "id">;

export const saveAdminCv = adminAction(
  "cv.save",
  async (id: string, cv: CvInput, options: { create: boolean }): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) => api.adminWrites.saveCv({ params: { id }, query: options, payload: cv }));
  },
);

export const deleteAdminCv = adminAction("cv.delete", async (id: string): Promise<void> => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  await callApi((api) => api.adminWrites.deleteCv({ params: { id } }));
});

/** Gives a CV the primary role (the PDF) or the website role (/curriculum). */
export const markAdminCv = adminAction(
  "cv.mark",
  async (id: string, role: "primary" | "website"): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) => api.adminWrites.markCv({ params: { id }, payload: { role } }));
  },
);

/**
 * How full each page of a CV's PDF is; a trial layout is printed and
 * shown, never stored. A plain server function, not a query or action: it runs
 * Chrome, and queries are refetched after admin writes.
 */
export async function checkCvPages({ id, trial }: { id: string; trial?: CvLayout | undefined }) {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) =>
    api.adminWrites.checkCvPages({
      params: { id },
      payload: trial === undefined ? {} : { trial },
    }),
  );
}

/**
 * A CV's printed content for /admin/cv-print/<id>, with trial steps when
 * given. One object argument, the trial field left out when there is none:
 * server function arguments travel as JSON, which can't carry undefined.
 */
export const adminCvPrintQuery = defineQuery(
  "admin-cv-print",
  async ({ id, trial }: { id: string; trial?: CvLayout }) => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    return callApi((api) => api.adminReads.cvPrint({ params: { id }, query: trial ?? {} }));
  },
);

export type { CvInput };
