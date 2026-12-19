import "server-only";
import type { Ai, D1Database } from "@cloudflare/workers-types";

interface Bindings {
  DB: D1Database;
  AI?: Ai;
  BROWSER?: Parameters<typeof import("@cloudflare/puppeteer").launch>[0];
  APP_STAGE?: string;
  CRON_SECRET?: string;
}

declare global {
  namespace Cloudflare {
    interface Env extends Bindings {}
  }
}

export async function getBindings(): Promise<Bindings> {
  const { env } = await import("cloudflare:workers");
  return env;
}
