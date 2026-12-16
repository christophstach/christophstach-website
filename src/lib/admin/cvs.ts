// The admin's CV writes, prints and page checks, as server functions.
// Arguments are typed for the caller and parsed again on the server.
import type { CvLayout } from "../../data/cv-print-layout";
import type { Cv } from "../../data/cvs";
import { query } from "@solidjs/router";
import { adminAction } from "./mutation";

/** A CV as the editor saves it. */
type CvInput = Omit<Cv, "id">;

export const saveAdminCv = adminAction(
  async (id: string, cv: CvInput, options: { create: boolean }): Promise<void> => {
    "use server";

    const admin = await import("../../server/admin-cvs");

    await admin.saveCv(id, cv, options);
  },
);

export const deleteAdminCv = adminAction(async (id: string): Promise<void> => {
  "use server";

  const admin = await import("../../server/admin-cvs");

  await admin.deleteCv(id);
});

/** Gives a CV the primary role (the PDF) or the website role (/curriculum). */
export const markAdminCv = adminAction(
  async (id: string, role: "primary" | "website"): Promise<void> => {
    "use server";

    const admin = await import("../../server/admin-cvs");

    await admin.markRole(id, role);
  },
);

/**
 * How full each page of a CV's PDF is; a trial layout is printed and
 * shown, never stored. A plain server function, not a query or action: it runs
 * Chrome, and queries are refetched after admin actions.
 */
export async function checkCvPages({ id, trial }: { id: string; trial?: CvLayout | undefined }) {
  "use server";

  const { CvLayoutSchema } = await import("../../data/cv-print-layout");
  const { decodeUnknownEffect, runServerEffect } = await import("../../server/effect");
  const admin = await import("../../server/admin-cvs");

  const parsedTrial =
    trial === undefined
      ? undefined
      : await runServerEffect(decodeUnknownEffect(CvLayoutSchema, trial));

  return admin.checkPages(id, parsedTrial);
}

/**
 * A CV's printed content for /admin/cv-print/<id>, with trial steps when
 * given. One object argument, the trial field left out when there is none:
 * server function arguments travel as JSON, which can't carry undefined.
 */
export const getAdminCvPrint = query(async ({ id, trial }: { id: string; trial?: CvLayout }) => {
  "use server";

  const { CvLayoutSchema } = await import("../../data/cv-print-layout");
  const { decodeUnknownEffect, runServerEffect } = await import("../../server/effect");
  const admin = await import("../../server/admin-cvs");

  const parsedTrial =
    trial === undefined
      ? undefined
      : await runServerEffect(decodeUnknownEffect(CvLayoutSchema, trial));

  return admin.printForAdmin(id, parsedTrial);
}, "admin-cv-print");

export type { CvInput };
