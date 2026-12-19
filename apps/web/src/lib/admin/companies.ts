// The admin's company writes and the lookup, as server functions. Arguments are
// typed for the caller and parsed again on the server.
import type { Company } from "../../data/companies";
import { adminAction } from "./mutation";

/** Starts describing a company by its name; answers its id. */
export const createAdminCompany = adminAction(async (name: string): Promise<string> => {
  "use server";

  const admin = await import("../../server/admin-companies");

  return admin.createAdminCompany(name);
});

export const saveAdminCompany = adminAction(
  async (id: string, company: Omit<Company, "id">): Promise<void> => {
    "use server";

    const admin = await import("../../server/admin-companies");

    await admin.saveAdminCompany(id, company);
  },
);

export const deleteAdminCompany = adminAction(async (id: string): Promise<void> => {
  "use server";

  const admin = await import("../../server/admin-companies");

  await admin.deleteAdminCompany(id);
});

/** Asks the free sources (YC, Wikidata, the ads) about the company again. */
export const recheckAdminCompany = adminAction(async (id: string): Promise<void> => {
  "use server";

  const admin = await import("../../server/admin-companies");

  await admin.recheckAdminCompany(id);
});
