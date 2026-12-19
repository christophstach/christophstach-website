// The server middleware chain, in front of page renders, server functions,
// and HTTP endpoints.
import { Effect } from "effect";
import type { StartMiddleware } from "@solidjs/vite-plugin";
import { env } from "./server/env";
import { paths } from "./lib/paths";
import { isProductionRequest } from "./lib/stage";
import { dispatchApiRequest } from "./server/api/router";
import { withPublicCache, workerCache } from "./server/edge-cache";
import { readSessionEffect } from "./server/session";

const NOINDEX_PREFIXES = ["/api/", "/auth/", "/admin/"];
const NOINDEX_EXACT = new Set(["/admin", "/login", "/cv-print"]);

function isNoindexPath(pathname: string): boolean {
  return (
    NOINDEX_EXACT.has(pathname) || NOINDEX_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

/** Where a request for this path has to go instead, given the session; undefined lets it through. */
function guardedPathEffect(request: Request, path: string): Effect.Effect<string | undefined> {
  return Effect.gen(function* () {
    const admin = paths.admin();
    const login = paths.login();
    const isAdmin = path === admin || path === `${admin}/` || path.startsWith(`${admin}/`);

    if (!isAdmin && path !== login) {
      return undefined;
    }

    const signedIn = (yield* readSessionEffect(request)) !== undefined;

    if (isAdmin) {
      return signedIn ? undefined : login;
    }

    return signedIn ? admin : undefined;
  });
}

const BASELINE_SECURITY_HEADERS: ReadonlyArray<readonly [string, string]> = [
  ["X-Content-Type-Options", "nosniff"],
  ["Referrer-Policy", "strict-origin-when-cross-origin"],
  ["X-Frame-Options", "DENY"],
  ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
];

const HSTS_HEADER = "max-age=31536000; includeSubDomains";

function buildCsp(scriptNonce: string | undefined): string {
  const scriptSrc =
    scriptNonce === undefined
      ? "script-src 'self'"
      : `script-src 'self' 'nonce-${scriptNonce}' 'strict-dynamic'`;

  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://avatars.githubusercontent.com",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; ");
}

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

  if (!isProductionRequest(url, env.APP_STAGE) || isNoindexPath(url.pathname)) {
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

const adminGuard: StartMiddleware = async (event, next) => {
  const url = new URL(event.request.url);
  const target = await Effect.runPromise(guardedPathEffect(event.request, url.pathname));

  return target === undefined ? next() : Response.redirect(new URL(target, url), 302);
};

const edgeCache: StartMiddleware = (event, next) =>
  withPublicCache(event.request, next, workerCache());

const apiEndpoints: StartMiddleware = async (event, next) => {
  const response = await dispatchApiRequest(event.request);
  return response ?? next();
};

export default [adminGuard, edgeCache, securityHeaders, apiEndpoints] satisfies StartMiddleware[];
