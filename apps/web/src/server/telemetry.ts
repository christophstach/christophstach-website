import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { operationAt } from "@christophstach/contracts";
import { thrown } from "@christophstach/contracts/telemetry/fields";
import { observe } from "@christophstach/contracts/telemetry/request";
import { TRACE_HEADER, traceHeaderOf } from "@christophstach/contracts/telemetry/trace-header";
import { configureServerErrors } from "@solidjs/web";
import { type Context, Data, Effect } from "effect";
import { paths } from "../lib/paths";
import { isAuthPath } from "./request-admission";

// The site's side of the telemetry both Workers share (contracts/telemetry): every request
// is an operation with a trace of its own, and every call to the API a span in it.
// docs/observability.md says how to read them.

/** What the current request's logs and spans run with. */
const current = new AsyncLocalStorage<Context.Context<never>>();

const PAGES: ReadonlyMap<string, string> = new Map([
  [paths(), "page.home"],
  [paths.curriculum(), "page.curriculum"],
  [paths.login(), "page.login"],
  [paths["cv-print"](), "page.cvPrint"],
]);

/** The admin's sections; an address below one may name a company, so only the section is told. */
const SECTION =
  /^\/admin\/(applications|collectors|companies|content|cover-letter-print|cover-letters|cv-print|cvs|postings|sent-print)(?:\/|$)/u;

/** What a request is called: the contract's id, or the kind of page. Never its address. */
export function siteOperation(method: string, pathname: string): string {
  const known = operationAt(method, pathname) ?? PAGES.get(pathname);

  if (known !== undefined) {
    return known;
  }

  if (isAuthPath(pathname)) {
    return "auth.other";
  }

  if (pathname === "/_server" || pathname.startsWith("/_server/")) {
    return "serverFunction";
  }

  const section = SECTION.exec(pathname)?.[1];

  if (section !== undefined) {
    return `page.admin.${section}`;
  }

  return pathname === "/admin" || pathname.startsWith("/admin/") ? "page.admin" : "page.other";
}

/** Runs an effect for its log lines, in the current request's trace if there is one. */
function report(effect: Effect.Effect<void>): void {
  const context = current.getStore();

  if (context !== undefined) {
    Effect.runSyncWith(context)(effect);
  }
}

/**
 * Takes over the errors Solid would print as they are, message and all. What the browser is
 * told stays Solid's rule, since nothing is returned.
 */
export function reportSiteErrors(): void {
  configureServerErrors({
    onError: (error, { kind }) => {
      const failure = thrown(error);

      report(
        failure.status !== undefined && failure.status < 500
          ? Effect.logInfo("Site code failed.", { kind, ...failure })
          : Effect.logError("Site code failed.", { kind, ...failure }),
      );
    },
  });
}

/** Answers a request as an operation of its own, whatever trace it says it belongs to. */
export function observeSite(
  request: Request,
  bindings: unknown,
  ctx: Pick<ExecutionContext, "waitUntil">,
  answer: () => Promise<Response>,
): Promise<Response> {
  const { pathname } = new URL(request.url);

  return observe(
    {
      worker: "site",
      bindings,
      waitUntil: (work) => {
        ctx.waitUntil(work);
      },
    },
    { name: siteOperation(request.method, pathname), method: request.method },
    ({ context }) => current.run(context, answer),
  );
}

/** The service binding itself failed; the API gave no answer. */
class ApiUnreachableError extends Data.TaggedError("ApiUnreachableError")<{
  readonly message: string;
  readonly cause: unknown;
}> {}

/**
 * Sends a request to the API in a span of its own, and tells the API that span. The header
 * is set here, after every header of the visitor's, so none of theirs is ever trusted: where
 * there is no span, it is taken out.
 */
export function askTraced(
  request: Request,
  send: (request: Request) => Promise<Response>,
): Promise<Response> {
  const context = current.getStore();
  const headers = new Headers(request.headers);

  headers.delete(TRACE_HEADER);

  if (context === undefined) {
    return send(new Request(request, { headers }));
  }

  const { pathname } = new URL(request.url);
  const name = operationAt(request.method, pathname) ?? "auth.other";

  return Effect.runPromiseWith(context)(
    Effect.gen(function* () {
      headers.set(TRACE_HEADER, traceHeaderOf(yield* Effect.currentSpan));

      const response = yield* Effect.tryPromise({
        try: () => send(new Request(request, { headers })),
        catch: (cause) =>
          new ApiUnreachableError({ message: "The API could not be reached.", cause }),
      });

      yield* Effect.annotateCurrentSpan({ status: response.status });

      return response;
    }).pipe(Effect.withSpan(name, { kind: "client" })),
  );
}
