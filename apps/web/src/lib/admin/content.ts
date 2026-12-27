// The admin's CV content reads and writes, as server functions. Arguments are
// typed for the caller and checked against the contract on the way to the API; writes run inside
// `adminAction`, which refreshes the reads each one changes.
import type { EntryRecord, Profile, SkillGroupRecord } from "../../data/cv";
import type { ProjectRecord } from "../../data/projects";
import { adminAction } from "./mutation";

export const saveAdminEntry = adminAction(
  "entry.save",
  async (entry: EntryRecord, options: { create: boolean }): Promise<EntryRecord> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    return callApi((api) =>
      api.adminWrites.saveEntry({ params: { id: entry.id }, query: options, payload: entry }),
    );
  },
);

export const deleteAdminEntry = adminAction("entry.delete", async (id: string): Promise<void> => {
  "use server";

  const { callApi } = await import("../../server/private-api");

  await callApi((api) => api.adminWrites.deleteEntry({ params: { id } }));
});

export const saveAdminSkillGroups = adminAction(
  "skills.save",
  async (groups: SkillGroupRecord[]): Promise<SkillGroupRecord[]> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    return callApi((api) => api.adminWrites.saveSkillGroups({ payload: groups }));
  },
);

export const saveAdminProfile = adminAction(
  "profile.save",
  async (profile: Profile): Promise<Profile> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    return callApi((api) => api.adminWrites.saveProfile({ payload: profile }));
  },
);

export const saveAdminProject = adminAction(
  "project.save",
  async (project: ProjectRecord, options: { create: boolean }): Promise<ProjectRecord> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    return callApi((api) =>
      api.adminWrites.saveProject({ params: { id: project.id }, query: options, payload: project }),
    );
  },
);

export const deleteAdminProject = adminAction(
  "project.delete",
  async (id: string): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) => api.adminWrites.deleteProject({ params: { id } }));
  },
);
