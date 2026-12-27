import { Context } from "effect";
import { HttpApi, type HttpApiGroup } from "effect/http-api";
import { Api, SiteApi } from "./api/index.ts";
import { type Caller, CallerOf, SetsCookies } from "./api/shared.ts";

/** One operation of the contract, as whoever routes requests needs it. */
interface Operation {
  /** "<group>.<endpoint>", e.g. "adminWrites.saveCv". */
  readonly id: string;
  readonly method: string;
  /** With its parameters named, e.g. "/api/admin/cvs/:id". */
  readonly path: string;
  /** Which Worker answers it. */
  readonly worker: "api" | "site";
  readonly caller: Caller;
  /** Its answer may carry several Set-Cookie headers. */
  readonly setsCookies: boolean;
}

function operationsOf<Id extends string, Groups extends HttpApiGroup.Constraint>(
  api: HttpApi.HttpApi<Id, Groups>,
  worker: Operation["worker"],
): Operation[] {
  const found: Operation[] = [];

  HttpApi.reflect(api, {
    onGroup: () => {},
    onEndpoint: ({ group, endpoint, mergedAnnotations }) => {
      found.push({
        id: `${group.identifier}.${endpoint.identifier}`,
        method: endpoint.method,
        path: endpoint.path,
        worker,
        caller: Context.get(mergedAnnotations, CallerOf),
        setsCookies: Context.get(mergedAnnotations, SetsCookies),
      });
    },
  });

  return found;
}

/** Every declared operation. */
const OPERATIONS: readonly Operation[] = [
  ...operationsOf(Api, "api"),
  ...operationsOf(SiteApi, "site"),
];

/** The addresses of a path of the contract. */
function patternOf(path: string): RegExp {
  const parts = path
    .split("/")
    .map((part) => (part.startsWith(":") ? "[^/]+" : part.replaceAll(".", String.raw`\.`)));

  return new RegExp(`^${parts.join("/")}$`, "u");
}

/** Addresses without a parameter first: "/postings/scoring" is no posting. */
const PATTERNS = OPERATIONS.toSorted(
  (a, b) => Number(a.path.includes(":")) - Number(b.path.includes(":")),
).map(({ id, method, path }) => ({ id, method, pattern: patternOf(path) }));

/** Which operation a request asks for, by its id; undefined for none of the contract's. */
function operationAt(method: string, pathname: string): string | undefined {
  const asked = method === "HEAD" ? "GET" : method;

  return PATTERNS.find((known) => known.method === asked && known.pattern.test(pathname))?.id;
}

export { OPERATIONS, operationAt, patternOf };
export type { Operation };
