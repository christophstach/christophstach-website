import "server-only";
import type { Ai, D1Database } from "@cloudflare/workers-types";

interface Bindings {
  DB: D1Database;
  AI?: Ai;
  BROWSER?: Parameters<typeof import("@cloudflare/puppeteer").launch>[0];
}

declare global {
  namespace Cloudflare {
    interface Env extends Bindings {}
  }
}

let local: Promise<Bindings> | undefined;

export async function getBindings(): Promise<Bindings> {
  if (import.meta.env.DEV) {
    local ??= import("wrangler").then(async ({ getPlatformProxy }) => {
      const proxy = await getPlatformProxy<Bindings>();
      return proxy.env;
    });
    return local;
  }

  const { env } = await import("cloudflare:workers");
  return env;
}
