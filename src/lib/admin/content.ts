// The admin's CV content reads and writes, as server functions. Arguments are
// typed for the caller and parsed again on the server; writes run inside
// `adminAction` (`action()`) so the router revalidates the admin's queries in a
// single flight.
import type { EntryRecord, Profile, SkillGroupRecord } from "../../data/cv";
import type { ProjectRecord } from "../../data/projects";
import { query } from "@solidjs/router";
import { adminAction } from "./mutation";

export const getAdminEntry = query(async (id: string) => {
  "use server";

  const admin = await import("../../server/admin-write");

  return admin.entry(id);
}, "admin-cv-entry");

export const getAdminProject = query(async (id: string) => {
  "use server";

  const admin = await import("../../server/admin-write");

  return admin.project(id);
}, "admin-project");

export const saveAdminEntry = adminAction(
  async (entry: EntryRecord, options: { create: boolean }): Promise<EntryRecord> => {
    "use server";

    const admin = await import("../../server/admin-write");

    return admin.saveEntry(entry.id, entry, options);
  },
);

export const deleteAdminEntry = adminAction(async (id: string): Promise<void> => {
  "use server";

  const admin = await import("../../server/admin-write");

  await admin.deleteEntry(id);
});

export const saveAdminSkillGroups = adminAction(
  async (groups: SkillGroupRecord[]): Promise<SkillGroupRecord[]> => {
    "use server";

    const admin = await import("../../server/admin-write");

    return admin.saveSkillGroups(groups);
  },
);

export const saveAdminProfile = adminAction(async (profile: Profile): Promise<Profile> => {
  "use server";

  const admin = await import("../../server/admin-write");

  return admin.saveProfile(profile);
});

export const saveAdminProject = adminAction(
  async (project: ProjectRecord, options: { create: boolean }): Promise<ProjectRecord> => {
    "use server";

    const admin = await import("../../server/admin-write");

    return admin.saveProject(project.id, project, options);
  },
);

export const deleteAdminProject = adminAction(async (id: string): Promise<void> => {
  "use server";

  const admin = await import("../../server/admin-write");

  await admin.deleteProject(id);
});
