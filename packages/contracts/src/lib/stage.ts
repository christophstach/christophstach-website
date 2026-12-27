import { SITE_URL } from "./site.ts";

const PRODUCTION_HOSTS = new Set([new URL(SITE_URL).hostname, `www.${new URL(SITE_URL).hostname}`]);

/**
 * True only for the live production hostname in the production stage.
 * Staging, preview, local dev, and `*.workers.dev` are always non-production
 * so they emit `X-Robots-Tag: noindex, nofollow` and `Disallow: /`.
 */
export function isProductionRequest(url: URL, stage?: string): boolean {
  if (stage !== undefined && stage !== "" && stage !== "production") {
    return false;
  }

  return PRODUCTION_HOSTS.has(url.hostname);
}
