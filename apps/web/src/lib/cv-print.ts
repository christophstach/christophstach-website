import type { PrintedCv } from "./cv";
import { defineQuery } from "./query";

/** The public CV: the primary CV, which /christoph-stach-cv.pdf prints. */
export const primaryCvQuery = defineQuery("cv-print", async (): Promise<PrintedCv> => {
  "use server";

  const { callApi } = await import("../server/private-api");

  return callApi((api) => api.publicData.primaryCv());
});
