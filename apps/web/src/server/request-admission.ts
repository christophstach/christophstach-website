import { ADMISSION, type AdmissionCode } from "@christophstach/contracts/data/admission";
import { Schema } from "effect";
import { RATE_PERIOD, REQUEST_BUDGETS, type RequestOperation } from "../data/admission.ts";
import { GOOGLE_SIGN_IN_PATH, PAGE_CHECKS_API_PATH } from "../data/endpoints.ts";

import { SITE_URL } from "../lib/site.ts";

export const COLLECTOR_PATTERN = /^\/api\/collectors\/([^/]+)$/u;
export const LEGACY_PAGE_CHECKS_PATH = "/api/desk/page-checks";

function isRead(method: string): boolean {
  return method === "GET" || method === "HEAD";
}

export function isAuthPath(path: string): boolean {
  return path === "/api/auth" || path.startsWith("/api/auth/");
}

/** Match machine exceptions as narrowly as the dispatcher. Every other
 * potential write (including Solid server functions) is a browser request. */
export function requestOperation(method: string, path: string): RequestOperation | undefined {
  if (
    (isRead(method) && path === GOOGLE_SIGN_IN_PATH) ||
    (method === "POST" && /^\/api\/auth\/sign-in\/social\/?$/u.test(path))
  ) {
    return "OAUTH_START";
  }
  if (isAuthPath(path)) {
    return "AUTH";
  }
  if (isRead(method) && (path === PAGE_CHECKS_API_PATH || path === LEGACY_PAGE_CHECKS_PATH)) {
    return "CRON";
  }
  if (method === "POST" && COLLECTOR_PATTERN.test(path)) {
    return "COLLECTOR";
  }
  return isRead(method) || method === "OPTIONS" ? undefined : "BROWSER_WRITE";
}

function reject(code: AdmissionCode): Response {
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  if (code === "RATE_LIMITED") {
    headers.set("Retry-After", String(RATE_PERIOD));
  }
  return Response.json({ code }, { status: ADMISSION[code].status, headers });
}

const decodeLimiter = Schema.decodeUnknownSync(
  Schema.declare<Pick<RateLimit, "limit">>(
    (value): value is Pick<RateLimit, "limit"> =>
      typeof value === "object" &&
      value !== null &&
      "limit" in value &&
      typeof value.limit === "function",
  ),
);
const decodeResult = Schema.decodeUnknownSync(Schema.Struct({ success: Schema.Boolean }));

function trustedOrigin(url: URL, stage: string | undefined, origin: string | null): boolean {
  if (origin !== url.origin) {
    return false;
  }
  if (stage === "production") {
    return origin === SITE_URL;
  }
  if (stage === "staging") {
    return origin === `https://staging.${new URL(SITE_URL).hostname}`;
  }
  return stage === "dev" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}

/** Admission runs before the first database lookup or parser. Only the edge
 * supplies CF-Connecting-IP. Internal scheduled calls have no visitor IP. */
export async function admitRequest(
  request: Request,
  stage: string | undefined,
  bindings: unknown,
): Promise<Request | Response> {
  const url = new URL(request.url);
  const operation = requestOperation(request.method, url.pathname);
  if (!operation) {
    return request;
  }

  if (
    operation !== "COLLECTOR" &&
    !isRead(request.method) &&
    request.method !== "OPTIONS" &&
    !trustedOrigin(url, stage, request.headers.get("origin"))
  ) {
    return reject("ORIGIN_DENIED");
  }

  try {
    const limiter = decodeLimiter(
      typeof bindings === "object" && bindings !== null
        ? Reflect.get(bindings, `LIMIT_${operation}`)
        : undefined,
    );
    const ip = request.headers.get("cf-connecting-ip") ?? "";
    const client = ip === "" ? "unattributed" : ip;
    const key = `${stage ?? "unknown"}:${operation}:${client}`;
    if (!decodeResult(await limiter.limit({ key })).success) {
      return reject("RATE_LIMITED");
    }
  } catch {
    return reject("RATE_LIMIT_UNAVAILABLE");
  }

  return boundedRequest(request, REQUEST_BUDGETS[operation].bytes);
}

async function boundedRequest(request: Request, limit: number): Promise<Request | Response> {
  const declared = request.headers.get("content-length");
  if (declared !== null && Number(declared) > limit) {
    return reject("BODY_TOO_LARGE");
  }
  if (request.body === null) {
    return request;
  }

  // Grow only as data arrives. A large declared length or many tiny chunks
  // must not force allocation of an 8 MiB buffer or an unbounded chunk list.
  // Leaving the loop early cancels the stream.
  let bytes = new Uint8Array(0);
  let length = 0;
  try {
    for await (const chunk of request.body) {
      const value: unknown = chunk;
      if (!(value instanceof Uint8Array)) {
        return reject("BAD_BODY");
      }
      const total = length + value.byteLength;
      if (total > limit) {
        return reject("BODY_TOO_LARGE");
      }
      if (bytes.length < total) {
        const grown = new Uint8Array(Math.min(limit, Math.max(total, bytes.length * 2)));
        grown.set(bytes);
        bytes = grown;
      }
      bytes.set(value, length);
      length = total;
    }
    const headers = new Headers(request.headers);
    headers.delete("content-length");
    return new Request(request, {
      method: request.method,
      headers,
      body: bytes.subarray(0, length),
    });
  } catch {
    return reject("BAD_BODY");
  }
}
