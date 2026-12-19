import { PAGE_CHECKS_API_PATH } from "../data/endpoints";
import { SITE_URL } from "../lib/site";

function readCronSecret(env: unknown): string | undefined {
  if (typeof env !== "object" || env === null) {
    return undefined;
  }

  const value: unknown = Reflect.get(env, "CRON_SECRET");
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export async function runScheduledPageChecks(
  fetchApp: (request: Request) => Promise<Response> | Response,
  env: unknown,
): Promise<void> {
  const secret = readCronSecret(env);

  if (secret === undefined) {
    throw new Error("Missing CRON_SECRET binding for scheduled page checks.");
  }

  const response = await fetchApp(
    new Request(`${SITE_URL}${PAGE_CHECKS_API_PATH}`, {
      headers: { authorization: `Bearer ${secret}` },
    }),
  );

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Scheduled page checks failed (${String(response.status)}): ${body}`);
  }
}
