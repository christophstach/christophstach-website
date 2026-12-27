// The admin's application writes, as server functions. Arguments are typed for
// the caller and checked against the contract on the way to the API.
import type { Application } from "../../data/applications";
import { defineQuery } from "../query";
import { adminAction } from "./mutation";

export const saveAdminApplication = adminAction(
  "application.save",
  async (application: Application, options: { create: boolean }): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) =>
      api.adminWrites.saveApplication({
        params: { id: application.id },
        query: options,
        payload: application,
      }),
    );
  },
);

export const deleteAdminApplication = adminAction(
  "application.delete",
  async (id: string): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) => api.adminWrites.deleteApplication({ params: { id } }));
  },
);

/**
 * Settles an application's next step: "done" moves it into the history,
 * "later" moves it three days on. `today` is the browser's day.
 */
export const settleAdminNextStep = adminAction(
  "application.settle",
  async (id: string, settle: { action: "done" | "later"; today: string }): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) => api.adminWrites.settleNextStep({ params: { id }, payload: settle }));
  },
);

/** Freezes what the application sends now: its CV and cover letters as they print. */
export const markAdminApplicationSent = adminAction(
  "application.sent",
  async (id: string): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) => api.adminWrites.markApplicationSent({ params: { id } }));
  },
);

/** The CV an application sent, as /admin/sent-print/<id> prints it. */
export const adminSentCvQuery = defineQuery("admin-sent-cv", async (id: string) => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) => api.adminReads.sentCv({ params: { id } }));
});

/** A cover letter an application sent, as /admin/sent-print/<id>/<letter> prints it. */
export const adminSentLetterQuery = defineQuery(
  "admin-sent-letter",
  async (id: string, letterId: string) => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    return callApi((api) => api.adminReads.sentLetter({ params: { id, letter: letterId } }));
  },
);
