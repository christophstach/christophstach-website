// What the site's Worker is built from and with, for a deployment (alchemy.run.ts) and for
// the browser journey (build-site.ts) alike.

export const SITE_ROOT = "../apps/web";
export const SITE_MAIN = "src/worker.ts";
export const COMPATIBILITY = { date: "2026-11-24", flags: ["nodejs_compat"] };
