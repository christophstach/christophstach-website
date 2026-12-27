import "server-only";
import {
  type ApiClient,
  ApiCallError,
  makeApiClient,
  runCall,
} from "@christophstach/contracts/client";
import { SESSION_COOKIES, readCookie } from "@christophstach/contracts/lib/cookies";
import { getRequestEvent } from "@solidjs/web";
import type { Effect } from "effect";
import { siteEnv } from "./env";
import { HttpError } from "./http";
import { askTraced } from "./telemetry";

// The way to the private API Worker. Server functions and the page guard ask it
// through the contract's typed client, which checks both directions; addresses
// that are the API's own are handed on as they are (api/router.ts).
//
// The client stays on the server: in the browser it would cost 70 kB (gzip), and
// server functions already bring its answers there.

/** Asks the API. The request keeps its public URL, which decides cookie names and callbacks. */
export async function fetchApi(request: Request): Promise<Response> {
  return askTraced(request, (traced) => siteEnv().API.fetch(traced));
}

/** The request being answered: whose session a call carries, and at which address. */
function visitorRequest(): Request {
  const event = getRequestEvent();

  if (event === undefined) {
    throw new Error("The API was asked outside a request.");
  }

  return event.request;
}

/** Stands for the visitor's origin until a call is made: one client serves every request. */
const ANY_ORIGIN = "https://site.invalid";

/** Sends a client's call for the visitor of this request, with their session and nothing else. */
async function askForVisitor(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const visitor = visitorRequest();
  const call = new Request(input, init);
  const { pathname, search } = new URL(call.url);
  const headers = new Headers(call.headers);
  const cookie = visitor.headers.get("cookie");

  if (cookie !== null) {
    headers.set("cookie", cookie);
  }

  return fetchApi(
    new Request(new URL(`${pathname}${search}`, visitor.url), {
      method: call.method,
      headers,
      redirect: "manual",
      ...(call.body === null ? {} : { body: await call.arrayBuffer() }),
    }),
  );
}

let client: ApiClient | undefined;

/** A failed call as an error the browser may see, with the status its session handling reads. */
function toHttpError(error: unknown): unknown {
  if (error instanceof ApiCallError) {
    return new HttpError(error.reason === "unreachable" ? 503 : 502, error.message);
  }

  return error instanceof Error && "status" in error && typeof error.status === "number"
    ? new HttpError(error.status, error.message)
    : error;
}

/** Calls an operation of the API as this request's visitor: `callApi((api) => api.adminReads.cvs())`. */
export async function callApi<A, E>(call: (api: ApiClient) => Effect.Effect<A, E>): Promise<A> {
  client ??= makeApiClient({ baseUrl: ANY_ORIGIN, fetch: askForVisitor });

  try {
    return await runCall(call(client));
  } catch (error) {
    throw toHttpError(error);
  }
}

/** Whether the visitor brings a session cookie; only the API can say if it's still good. */
function hasSessionCookie(request: Request): boolean {
  const header = request.headers.get("cookie");

  return SESSION_COOKIES.some((name) => (readCookie(header, name) ?? "") !== "");
}

/** Whether this request comes from the signed-in owner. Fails where nobody can tell. */
export async function isOwner(): Promise<boolean> {
  return (
    hasSessionCookie(visitorRequest()) && (await callApi((api) => api.auth.session())) !== null
  );
}

/** Ends the visitor's session; answers the Set-Cookie headers that clear it in the browser. */
export async function endApiSession(): Promise<string[]> {
  const visitor = visitorRequest();
  const headers = new Headers();

  for (const name of ["cookie", "origin", "user-agent"]) {
    const value = visitor.headers.get(name);

    if (value !== null) {
      headers.set(name, value);
    }
  }

  // Not through the client: a schema's headers hold one value per name, cookies are several.
  const response = await fetchApi(
    new Request(new URL("/api/auth/sign-out", visitor.url), { method: "POST", headers }),
  );

  if (!response.ok) {
    throw new HttpError(response.status, "Signing out failed. Try again.");
  }

  return response.headers.getSetCookie();
}
