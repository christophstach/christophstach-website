// The admin's posting and collector writes, as server functions. Arguments are
// typed for the caller and parsed again on the server.
import type { AtsBoard, CollectorType, PostingEdit, PostingStatus } from "../../data/postings";
import { adminAction } from "./mutation";

/** Reads the job ad at an address into the inbox; answers its posting's id. */
export const addAdminPostingByUrl = adminAction(async (url: string): Promise<string> => {
  "use server";

  const admin = await import("../../server/admin-postings");

  return admin.addAdminPostingByUrl(url);
});

export const saveAdminPosting = adminAction(
  async (id: string, edit: PostingEdit): Promise<void> => {
    "use server";

    const admin = await import("../../server/admin-postings");

    await admin.saveAdminPosting(id, edit);
  },
);

export const setAdminPostingsStatus = adminAction(
  async (ids: string[], status: PostingStatus): Promise<void> => {
    "use server";

    const admin = await import("../../server/admin-postings");

    await admin.setAdminPostingsStatus({ ids, status });
  },
);

export const deleteAdminPosting = adminAction(async (id: string): Promise<void> => {
  "use server";

  const admin = await import("../../server/admin-postings");

  await admin.deleteAdminPosting(id);
});

/** Makes an application from a posting; answers the application's id. */
export const applyToAdminPosting = adminAction(async (id: string): Promise<string> => {
  "use server";

  const admin = await import("../../server/admin-postings");

  return admin.applyToAdminPosting(id);
});

/**
 * Makes a collector; answers its secret, which only this answer shows, or ""
 * for one the admin runs itself. A job board collector takes its board.
 */
export const createAdminCollector = adminAction(
  async (
    id: string,
    collector: { type: CollectorType; label: string; board?: AtsBoard },
  ): Promise<string> => {
    "use server";

    const admin = await import("../../server/admin-postings");

    return admin.createAdminCollector(id, collector);
  },
);

export const updateAdminCollector = adminAction(
  async (
    id: string,
    change: { label: string; active: boolean; board?: AtsBoard },
  ): Promise<void> => {
    "use server";

    const admin = await import("../../server/admin-postings");

    await admin.updateAdminCollector(id, change);
  },
);

/** Reads a job board collector's board now; answers what it found. */
export const runAdminCollector = adminAction(
  async (id: string): Promise<{ found: number; added: number; closed: number }> => {
    "use server";

    const admin = await import("../../server/admin-postings");

    return admin.runAdminCollector(id);
  },
);

/** Replaces a collector's secret; answers the new one. */
export const renewAdminCollectorSecret = adminAction(async (id: string): Promise<string> => {
  "use server";

  const admin = await import("../../server/admin-postings");

  return admin.renewAdminCollectorSecret(id);
});

export const deleteAdminCollector = adminAction(async (id: string): Promise<void> => {
  "use server";

  const admin = await import("../../server/admin-postings");

  await admin.deleteAdminCollector(id);
});

/** Reads a collector's postings again from what it was sent; answers how many. */
export const rereadAdminCollector = adminAction(async (id: string): Promise<number> => {
  "use server";

  const admin = await import("../../server/admin-postings");

  return admin.rereadAdminCollector(id);
});

/** How a scoring run went: what it scored, why it stopped, what is left. */
export interface AdminScoreRun {
  model: string;
  scored: string[];
  error: string;
  left: number;
}

/** Scores one posting now, also if it has a score. */
export const scoreAdminPosting = adminAction(async (id: string): Promise<AdminScoreRun> => {
  "use server";

  const admin = await import("../../server/admin-postings");

  return admin.scoreAdminPosting(id);
});

/** Scores the postings due for it, for about a minute. */
export const scoreAdminPostings = adminAction(async (): Promise<AdminScoreRun> => {
  "use server";

  const admin = await import("../../server/admin-postings");

  return admin.scoreAdminPostings();
});

/** Writes what the admin looks for; older scores count as stale. */
export const saveAdminJobSearch = adminAction(async (notes: string): Promise<void> => {
  "use server";

  const admin = await import("../../server/admin-postings");

  await admin.saveAdminJobSearch(notes);
});
