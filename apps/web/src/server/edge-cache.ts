import { publicCacheKey as cacheKeyOf } from "@christophstach/contracts/lib/public-cache";
import { siteEnv } from "./env.ts";
import { CV_HOME_API_PATH, CV_PDF_PATH, CV_WEBSITE_API_PATH } from "../data/endpoints.ts";
import { deliverTemplate, splitRender } from "./page-template.ts";

const media = new Map([
  ["/", "text/html"],
  ["/curriculum", "text/html"],
  ["/sitemap.xml", "application/xml"],
  [CV_HOME_API_PATH, "application/json"],
  [CV_WEBSITE_API_PATH, "application/json"],
  [CV_PDF_PATH, "application/pdf"],
]);

interface PublicCache {
  match(key: Request): Promise<Response | undefined>;
  put(key: Request, response: Response): Promise<void>;
  delete(key: Request): Promise<boolean>;
}

function isPublicCache(value: unknown): value is PublicCache {
  return (
    typeof value === "object" &&
    value !== null &&
    "match" in value &&
    typeof value.match === "function" &&
    "put" in value &&
    typeof value.put === "function" &&
    "delete" in value &&
    typeof value.delete === "function"
  );
}

export function workerCache(): PublicCache | undefined {
  if (typeof caches === "undefined" || !("default" in caches)) {
    return undefined;
  }
  const candidate: unknown = caches.default;
  return isPublicCache(candidate) ? candidate : undefined;
}

/** The key a public URL is cached under, for this deployment. */
export function publicCacheKey(path: string, base: string): string {
  return cacheKeyOf(path, base, siteEnv().WEB_BUILD_ID);
}

function isCacheable(response: Response, type: string): boolean {
  return (
    response.status === 200 &&
    !response.headers.has("set-cookie") &&
    response.headers.get("content-type")?.split(";")[0] === type &&
    !/private|no-store/iu.test(response.headers.get("cache-control") ?? "")
  );
}

/** A public page: the cache keeps a template, and every visit gets its own script nonce. */
async function withCachedPage(
  key: Request,
  next: () => Promise<Response>,
  cache: PublicCache,
  renderNonce: string,
): Promise<Response> {
  const hit = await cache.match(key);
  if (hit !== undefined) {
    const page = await deliverTemplate(hit);
    if (page !== undefined) {
      return page;
    }
    await cache.delete(key).catch(() => false);
  }

  const rendered = await next();
  if (!isCacheable(rendered, "text/html")) {
    return rendered;
  }
  const { response, template } = await splitRender(rendered, renderNonce);
  if (template !== undefined) {
    await cache.put(key, template).catch(() => {});
  }
  return response;
}

/** Store only canonical anonymous responses. Send clients a revalidation policy
 * so that a zone purge also takes effect on their next visit. Pages are cached only
 * when `renderNonce`, the nonce `next` renders their scripts with, is known. */
export async function withPublicCache(
  request: Request,
  next: () => Promise<Response>,
  cache: PublicCache | undefined,
  renderNonce?: string,
): Promise<Response> {
  const url = new URL(request.url);
  const type = media.get(url.pathname);
  if (
    cache === undefined ||
    type === undefined ||
    request.method !== "GET" ||
    url.search !== "" ||
    request.headers.has("authorization") ||
    request.headers.has("range") ||
    /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=/u.test(request.headers.get("cookie") ?? "")
  ) {
    return next();
  }

  const key = new Request(publicCacheKey(url.pathname, url.origin));
  if (type === "text/html") {
    return renderNonce === undefined ? next() : withCachedPage(key, next, cache, renderNonce);
  }

  const hit = await cache.match(key);
  const response = hit ?? (await next());
  if (!isCacheable(response, type)) {
    return response;
  }

  const headers = new Headers(response.headers);
  if (!hit) {
    headers.set("Cache-Control", "public, max-age=86400");
    await cache.put(key, new Response(response.clone().body, { headers })).catch(() => {});
  }
  headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  return new Response(response.body, { headers });
}
