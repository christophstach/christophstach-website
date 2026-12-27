// The admin's company writes and the lookup, as server functions. Arguments are
// typed for the caller and checked against the contract on the way to the API.
import type { Company } from "../../data/companies";
import { adminAction } from "./mutation";

/** Starts describing a company by its name; answers its id. */
export const createAdminCompany = adminAction(
  "company.create",
  async (name: string): Promise<string> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    const { id } = await callApi((api) => api.adminWrites.createCompany({ payload: { name } }));

    return id;
  },
);

export const saveAdminCompany = adminAction(
  "company.save",
  async (id: string, company: Omit<Company, "id">): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) => api.adminWrites.saveCompany({ params: { id }, payload: company }));
  },
);

export const deleteAdminCompany = adminAction(
  "company.delete",
  async (id: string): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) => api.adminWrites.deleteCompany({ params: { id } }));
  },
);

/** Asks the free sources (YC, Wikidata, the ads) about the company again. */
export const recheckAdminCompany = adminAction(
  "company.check",
  async (id: string): Promise<void> => {
    "use server";

    const { callApi } = await import("../../server/private-api");

    await callApi((api) => api.adminWrites.checkCompany({ params: { id } }));
  },
);
