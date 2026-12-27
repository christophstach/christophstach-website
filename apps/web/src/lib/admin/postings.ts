// The admin's posting and collector writes, as server functions. Arguments are
// typed for the caller and checked against the contract on the way to the API.
import type { AtsBoard, CollectorType, PostingEdit, PostingStatus } from "../../data/postings";
import { adminAction } from "./mutation";

/** Reads the job ad at an address into the inbox; answers its posting's id. */
export const addAdminPostingByUrl = adminAction(
  "posting.add",
  async (url: string): Promise<string> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    const { id } = await callApi((api) => api.adminWrites.addPosting({ payload: { url } }));

    return id;
  },
);

export const saveAdminPosting = adminAction(
  "posting.save",
  async (id: string, edit: PostingEdit): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) => api.adminWrites.savePosting({ params: { id }, payload: edit }));
  },
);

export const setAdminPostingsStatus = adminAction(
  "posting.status",
  async (ids: string[], status: PostingStatus): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) => api.adminWrites.setPostingsStatus({ payload: { ids, status } }));
  },
);

export const deleteAdminPosting = adminAction(
  "posting.delete",
  async (id: string): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) => api.adminWrites.deletePosting({ params: { id } }));
  },
);

/** Makes an application from a posting; answers the application's id. */
export const applyToAdminPosting = adminAction(
  "posting.apply",
  async (id: string): Promise<string> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    const application = await callApi((api) => api.adminWrites.applyToPosting({ params: { id } }));

    return application.id;
  },
);

/**
 * Makes a collector; answers its secret, which only this answer shows, or ""
 * for one the admin runs itself. A job board collector takes its board.
 */
export const createAdminCollector = adminAction(
  "collector.create",
  async (
    id: string,
    collector: { type: CollectorType; label: string; board?: AtsBoard },
  ): Promise<string> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    const { secret } = await callApi((api) =>
      api.adminWrites.createCollector({ params: { id }, payload: collector }),
    );

    return secret;
  },
);

export const updateAdminCollector = adminAction(
  "collector.update",
  async (
    id: string,
    change: { label: string; active: boolean; board?: AtsBoard },
  ): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) => api.adminWrites.updateCollector({ params: { id }, payload: change }));
  },
);

/** Reads a job board collector's board now; answers what it found. */
export const runAdminCollector = adminAction(
  "collector.run",
  async (id: string): Promise<{ found: number; added: number; closed: number }> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    return callApi((api) => api.adminWrites.runCollector({ params: { id } }));
  },
);

/** Replaces a collector's secret; answers the new one. */
export const renewAdminCollectorSecret = adminAction(
  "collector.renew",
  async (id: string): Promise<string> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    const { secret } = await callApi((api) =>
      api.adminWrites.renewCollectorSecret({ params: { id } }),
    );

    return secret;
  },
);

export const deleteAdminCollector = adminAction(
  "collector.delete",
  async (id: string): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) => api.adminWrites.deleteCollector({ params: { id } }));
  },
);

/** Reads a collector's postings again from what it was sent; answers how many. */
export const rereadAdminCollector = adminAction(
  "collector.reread",
  async (id: string): Promise<number> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    const { read } = await callApi((api) => api.adminWrites.rereadCollector({ params: { id } }));

    return read;
  },
);

/** How a scoring run went: what it scored, why it stopped, what is left. */
export interface AdminScoreRun {
  model: string;
  scored: string[];
  error: string;
  left: number;
}

/** Scores one posting now, also if it has a score. */
export const scoreAdminPosting = adminAction(
  "posting.score",
  async (id: string): Promise<AdminScoreRun> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    return callApi((api) => api.adminWrites.scorePosting({ params: { id } }));
  },
);

/** Scores the postings due for it, for about a minute. */
export const scoreAdminPostings = adminAction("posting.score", async (): Promise<AdminScoreRun> => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) => api.adminWrites.scorePostings());
});

/** Writes what the admin looks for; older scores count as stale. */
export const saveAdminJobSearch = adminAction(
  "search.save",
  async (notes: string): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) => api.adminWrites.saveJobSearch({ payload: { notes } }));
  },
);
