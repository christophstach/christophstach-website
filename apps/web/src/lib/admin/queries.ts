// The admin's reads: shared between a route's preload and its render, and
// refreshed after the admin writes that change them (./mutation.ts). Each body
// runs on the site's server, which asks the private API; the server-only module is
// imported inside it, so the client build never resolves it.
import type { CvListSchema } from "@christophstach/contracts/schemas/answers";
import { defineQuery } from "../query";

// What the reads answer, for components that pass their rows around.
type AdminCvs = typeof CvListSchema.Type;
type AdminCv = AdminCvs["cvs"][number];

export const adminCvsQuery = defineQuery("admin-cvs", async () => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) => api.adminReads.cvs());
});

export const adminApplicationsQuery = defineQuery("admin-applications", async () => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) => api.adminReads.applications());
});

export const adminCoverLettersQuery = defineQuery("admin-cover-letters", async () => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) => api.adminReads.coverLetters());
});

export const adminContentQuery = defineQuery("admin-cv-content", async () => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) => api.adminReads.content());
});

export const adminProfileQuery = defineQuery("admin-profile", async () => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) => api.adminReads.profile());
});

export const adminProjectsQuery = defineQuery("admin-projects", async () => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) => api.adminReads.projects());
});

export const adminPostingsQuery = defineQuery("admin-postings", async () => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) => api.adminReads.postings());
});

export const adminCollectorsQuery = defineQuery("admin-collectors", async () => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) => api.adminReads.collectors());
});

export const adminCompaniesQuery = defineQuery("admin-companies", async () => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) => api.adminReads.companies());
});

/** What the admin looks for (the scoring model's brief), and that model. */
export const adminJobSearchQuery = defineQuery("admin-job-search", async () => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) => api.adminReads.jobSearch());
});

/** Who is signed in; another account's answer drops what was read before it. */
export const adminUserQuery = defineQuery(
  "admin-user",
  async () => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    return callApi((api) => api.adminReads.user());
  },
  (user) => String(user.githubId),
);

export type { AdminCv, AdminCvs };
