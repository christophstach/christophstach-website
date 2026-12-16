// The admin's reads as router queries: cached per key, shared between a
// route's preload and its render, revalidated after admin writes. Each body
// runs on the server; the server-only module is imported inside it, so the
// client build never resolves it.
import type { adminCvs } from "../../server/admin-read";
import { query } from "@solidjs/router";

// What the reads answer, for components that pass their rows around (a
// type-only import of the server module: no runtime edge).
type AdminCvs = Awaited<ReturnType<typeof adminCvs>>;
type AdminCv = AdminCvs["cvs"][number];

export const getAdminCvs = query(async () => {
  "use server";

  const admin = await import("../../server/admin-read");

  return admin.adminCvs();
}, "admin-cvs");

export const getAdminApplications = query(async () => {
  "use server";

  const admin = await import("../../server/admin-read");

  return admin.adminApplications();
}, "admin-applications");

export const getAdminCoverLetters = query(async () => {
  "use server";

  const admin = await import("../../server/admin-read");

  return admin.adminCoverLetters();
}, "admin-cover-letters");

export const getAdminContent = query(async () => {
  "use server";

  const admin = await import("../../server/admin-read");

  return admin.adminContent();
}, "admin-cv-content");

export const getAdminProfile = query(async () => {
  "use server";

  const admin = await import("../../server/admin-read");

  return admin.adminProfile();
}, "admin-profile");

export const getAdminProjects = query(async () => {
  "use server";

  const admin = await import("../../server/admin-read");

  return admin.adminProjects();
}, "admin-projects");

export const getAdminPostings = query(async () => {
  "use server";

  const admin = await import("../../server/admin-read");

  return admin.adminPostings();
}, "admin-postings");

export const getAdminCollectors = query(async () => {
  "use server";

  const admin = await import("../../server/admin-read");

  return admin.adminCollectors();
}, "admin-collectors");

export const getAdminCompanies = query(async () => {
  "use server";

  const admin = await import("../../server/admin-read");

  return admin.adminCompanies();
}, "admin-companies");

/** What the admin looks for (the scoring model's brief), and that model. */
export const getAdminJobSearch = query(async () => {
  "use server";

  const admin = await import("../../server/admin-postings");

  return admin.adminJobSearch();
}, "admin-job-search");

export const getAdminUser = query(async () => {
  "use server";

  const admin = await import("../../server/admin-read");

  return admin.requireUser();
}, "admin-user");

export type { AdminCv, AdminCvs };
