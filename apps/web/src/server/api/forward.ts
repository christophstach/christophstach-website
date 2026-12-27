import "server-only";
import { OPERATIONS, patternOf } from "@christophstach/contracts";
import { fetchApi } from "../private-api";

// The API's public addresses. The contract says which operations a browser or a
// machine calls; an operation only the site calls has no address out here.

interface Address {
  readonly methods: ReadonlySet<string>;
  readonly pattern: RegExp;
}

const ADDRESSES: readonly Address[] = OPERATIONS.filter(
  ({ worker, caller }) => worker === "api" && caller !== "site",
).map(({ method, path }) => ({
  methods: new Set(method === "GET" ? ["GET", "HEAD"] : [method]),
  pattern: patternOf(path),
}));

/** Whether the API answers this at the site's public address. */
export function isForwarded(method: string, pathname: string): boolean {
  return ADDRESSES.some(({ methods, pattern }) => methods.has(method) && pattern.test(pathname));
}

/**
 * What only something between the visitor and the API could say of a request: where it
 * really went, which trace it belongs to, or anything one of our own parts tells another. The
 * API goes by the URL, and by the trace `fetchApi` sets after this.
 */
const INTERNAL_HEADER =
  /^(?:forwarded|traceparent|tracestate|baggage|b3|x-b3-.*|x-forwarded-(?:host|port|proto|prefix)|x-(?:original|rewrite)-url|x-http-method(?:-override)?|x-internal-.*)$/u;

/**
 * Hands a request to the API as it came, and its answer back untouched: redirects aren't
 * followed, and each cookie stays a header of its own. `request` is what admission let
 * through, whose body it may have read already.
 */
export async function forward(request: Request): Promise<Response> {
  const headers = new Headers(request.headers);

  for (const name of request.headers.keys()) {
    if (INTERNAL_HEADER.test(name)) {
      headers.delete(name);
    }
  }

  try {
    return await fetchApi(new Request(request, { headers, redirect: "manual" }));
  } catch {
    return new Response("The server could not be reached. Try again.", {
      status: 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
}
