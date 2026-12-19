import { definePlugin } from "nitro";
import type { NitroApp } from "nitro/types";
import { PAGE_CHECKS_API_PATH } from "../../src/data/endpoints.ts";
import { SITE_URL } from "../../src/lib/site.ts";

function readCronSecret(env: unknown): string | undefined {
  if (typeof env !== "object" || env === null) {
    return undefined;
  }

  const value: unknown = Reflect.get(env, "CRON_SECRET");
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export async function runScheduledPageChecks(
  fetchApp: NitroApp["fetch"],
  env: unknown,
): Promise<void> {
  const secret = readCronSecret(env);
  if (!secret) {
    throw new Error("Missing CRON_SECRET binding for scheduled page checks.");
  }

  const response = await fetchApp(
    new Request(`${SITE_URL}${PAGE_CHECKS_API_PATH}`, {
      headers: { authorization: `Bearer ${secret}` },
    }),
  );

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Scheduled page checks failed (${response.status}): ${body}`);
  }
}

export default definePlugin((nitro) => {
  nitro.hooks.hook("cloudflare:scheduled", ({ env, context }) => {
    context.waitUntil(runScheduledPageChecks((request) => nitro.fetch(request), env));
  });
});
