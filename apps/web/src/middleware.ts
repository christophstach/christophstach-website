// The server middleware chain, in front of page renders, server functions,
// and HTTP endpoints.
import { env as workerEnv } from "cloudflare:workers";
import { admitRequest } from "./server/request-admission";
import type { StartMiddleware } from "@solidjs/vite-plugin";
import { siteEnv } from "./server/env";
import { paths } from "./lib/paths";
import { isProductionRequest } from "./lib/stage";
import { dispatchApiRequest } from "./server/api/router";
import { buildCsp } from "./server/csp";
import { withPublicCache, workerCache } from "./server/edge-cache";
import { isOwner } from "./server/private-api";

const NOINDEX_PREFIXES = ["/api/", "/auth/", "/admin/"];
const NOINDEX_EXACT = new Set(["/admin", "/login", "/cv-print"]);

function isNoindexPath(pathname: string): boolean {
  return (
    NOINDEX_EXACT.has(pathname) || NOINDEX_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

/**
 * Where a request for this path has to go instead, given the session; undefined lets it
 * through. Spares a visitor the render: the API checks the session of every read itself.
 */
async function guardedPath(path: string): Promise<string | undefined> {
  const admin = paths.admin();
  const login = paths.login();
  const isAdmin = path === admin || path === `${admin}/` || path.startsWith(`${admin}/`);

  if (isAdmin) {
    return (await isOwner()) ? undefined : login;
  }

  // Where nobody can say who this is, the login page still opens.
  return path === login && (await isOwner().catch(() => false)) ? admin : undefined;
}

const BASELINE_SECURITY_HEADERS: ReadonlyArray<readonly [string, string]> = [
  ["X-Content-Type-Options", "nosniff"],
  ["Referrer-Policy", "strict-origin-when-cross-origin"],
  ["X-Frame-Options", "DENY"],
  ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
];

const HSTS_HEADER = "max-age=31536000; includeSubDomains";

function readScriptNonce(event: Parameters<StartMiddleware>[0]): string | undefined {
  if (typeof event.nonce === "string" && event.nonce.length > 0) {
    return event.nonce;
  }

  if (typeof event.nonce === "object" && event.nonce !== null) {
    return typeof event.nonce.script === "string" && event.nonce.script.length > 0
      ? event.nonce.script
      : undefined;
  }

  return undefined;
}

/**
 * Generates a per-request CSP script nonce before SSR runs and attaches strict
 * security and non-production indexing headers without mutating immutable responses.
 * It wraps the edge cache, so hits get these headers anew; a page from the cache
 * brings the policy for its own nonce.
 */
const securityHeaders: StartMiddleware = async (event, next) => {
  const generated = crypto.randomUUID();
  event.nonce ??= { script: generated, style: false };

  const response = await next();
  const headers = new Headers(response.headers);

  for (const [name, value] of BASELINE_SECURITY_HEADERS) {
    if (!headers.has(name)) {
      headers.set(name, value);
    }
  }

  if (!headers.has("Content-Security-Policy")) {
    const isHtml = response.headers.get("content-type")?.startsWith("text/html") === true;
    headers.set("Content-Security-Policy", buildCsp(isHtml ? readScriptNonce(event) : undefined));
  }

  const url = new URL(event.request.url);

  if (!isProductionRequest(url, siteEnv().APP_STAGE) || isNoindexPath(url.pathname)) {
    headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  if (url.protocol === "https:" && !headers.has("Strict-Transport-Security")) {
    headers.set("Strict-Transport-Security", HSTS_HEADER);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};

const requestAdmission: StartMiddleware = async (event, next) => {
  const result = await admitRequest(event.request, siteEnv().APP_STAGE, workerEnv);
  if (result instanceof Response) {
    return result;
  }
  event.request = result;
  return next();
};

const adminGuard: StartMiddleware = async (event, next) => {
  const url = new URL(event.request.url);
  let target: string | undefined;

  try {
    target = await guardedPath(url.pathname);
  } catch {
    // Not the login page: whoever is signed in still is.
    return new Response("The admin can't be reached right now. Try again in a moment.", {
      status: 503,
      headers: { "Cache-Control": "private, no-store", "Retry-After": "10" },
    });
  }

  return target === undefined ? next() : Response.redirect(new URL(target, url), 302);
};

const edgeCache: StartMiddleware = (event, next) =>
  withPublicCache(event.request, next, workerCache(), readScriptNonce(event));

const apiEndpoints: StartMiddleware = async (event, next) => {
  const response = await dispatchApiRequest(event.request);
  return response ?? next();
};

export default [
  requestAdmission,
  adminGuard,
  securityHeaders,
  edgeCache,
  apiEndpoints,
] satisfies StartMiddleware[];
