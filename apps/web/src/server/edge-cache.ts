import { BUILD_ID } from "../build-id.ts";
import { CV_HOME_API_PATH, CV_PDF_PATH, CV_WEBSITE_API_PATH } from "../data/endpoints.ts";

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
}

function isPublicCache(value: unknown): value is PublicCache {
  return (
    typeof value === "object" &&
    value !== null &&
    "match" in value &&
    typeof value.match === "function" &&
    "put" in value &&
    typeof value.put === "function"
  );
}

export function workerCache(): PublicCache | undefined {
  if (typeof caches === "undefined" || !("default" in caches)) {
    return undefined;
  }
  const candidate: unknown = caches.default;
  return isPublicCache(candidate) ? candidate : undefined;
}

/** The key a public URL is cached under. It names the build, because a page links the
 * hashed scripts and styles of its own build, and a deploy removes the older ones. */
export function publicCacheKey(path: string, base: string): string {
  const url = new URL(path, base);
  url.searchParams.set("build", BUILD_ID);
  return url.href;
}

/** Store only canonical anonymous responses. Send clients a revalidation policy
 * so that a zone purge also takes effect on their next visit. */
export async function withPublicCache(
  request: Request,
  next: () => Promise<Response>,
  cache: PublicCache | undefined,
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
  const hit = await cache.match(key);
  const response = hit ?? (await next());
  if (
    response.status !== 200 ||
    response.headers.has("set-cookie") ||
    response.headers.get("content-type")?.split(";")[0] !== type ||
    /private|no-store/iu.test(response.headers.get("cache-control") ?? "")
  ) {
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

export async function purgePublicCache(
  request: Request,
  paths: readonly string[],
  zone: string,
  token: string,
  signal: AbortSignal,
): Promise<void> {
  const files = paths.map((path) => publicCacheKey(path, request.url));
  const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${zone}/purge_cache`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ files }),
    signal,
  });
  const result: unknown = await response.json();
  if (
    !response.ok ||
    result === null ||
    typeof result !== "object" ||
    !("success" in result) ||
    result.success !== true
  ) {
    throw new Error(`Cloudflare cache purge failed (${response.status})`);
  }
}
