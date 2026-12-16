// The admin's application writes, as server functions. Arguments are typed for
// the caller and parsed again on the server.
import type { Application } from "../../data/applications";
import { query } from "@solidjs/router";
import { adminAction } from "./mutation";

export const saveAdminApplication = adminAction(
  async (application: Application, options: { create: boolean }): Promise<void> => {
    "use server";

    const admin = await import("../../server/admin-applications");

    await admin.saveAdminApplication(application.id, application, options);
  },
);

export const deleteAdminApplication = adminAction(async (id: string): Promise<void> => {
  "use server";

  const admin = await import("../../server/admin-applications");

  await admin.deleteAdminApplication(id);
});

/**
 * Settles an application's next step: "done" moves it into the history,
 * "later" moves it three days on. `today` is the browser's day.
 */
export const settleAdminNextStep = adminAction(
  async (id: string, settle: { action: "done" | "later"; today: string }): Promise<void> => {
    "use server";

    const admin = await import("../../server/admin-applications");

    await admin.settleAdminNextStep(id, settle);
  },
);

/** Freezes what the application sends now: its CV and cover letters as they print. */
export const markAdminApplicationSent = adminAction(async (id: string): Promise<void> => {
  "use server";

  const admin = await import("../../server/admin-applications");

  await admin.markAdminApplicationSent(id);
});

/** The CV an application sent, as /admin/sent-print/<id> prints it. */
export const getAdminSentCv = query(async (id: string) => {
  "use server";

  const admin = await import("../../server/admin-applications");

  return admin.sentCv(id);
}, "admin-sent-cv");

/** A cover letter an application sent, as /admin/sent-print/<id>/<letter> prints it. */
export const getAdminSentLetter = query(async (id: string, letterId: string) => {
  "use server";

  const admin = await import("../../server/admin-applications");

  return admin.sentLetter(id, letterId);
}, "admin-sent-letter");
