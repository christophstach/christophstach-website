import type { Operation } from "../src/operations.ts";
import { type Node, isNode, nameOf, parse, walk } from "./syntax.ts";

// Finds every operation web offers or calls in its source, and compares them
// with the contract. What it can't read counts as unmapped, never as fine.

/** Web's files by path relative to apps/web, e.g. "src/worker.ts". */
type Sources = ReadonlyMap<string, string>;

/** Something in the source that needs an operation behind it. */
interface Found {
  readonly kind: "server function" | "route" | "link" | "request";
  /** Where, and what is written there. */
  readonly at: string;
  /** The address it stands for, "param" for each part it fills in; undefined if that can't be told. */
  readonly path?: string | undefined;
}

interface Problem {
  readonly at: string;
  readonly message: string;
}

const ROUTER = "src/server/api/router.ts";
const FUNCTIONS = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
  "MethodDefinition",
]);
/** What sends a request, called or constructed. */
const SENDERS = new Set(["fetch", "sendBeacon", "EventSource", "WebSocket", "XMLHttpRequest"]);
/** What the browser's own ones hang on; any other `x.fetch` is a Worker's handler or binding. */
const BROWSER_GLOBALS = new Set(["window", "globalThis", "self", "navigator"]);
/** The dispatcher's checks that take a whole family of paths, by name. */
const FAMILIES: Readonly<Record<string, string>> = { isAuthPath: "/api/auth/" };
/** The dispatcher's check that takes its addresses from the contract, so none can lack one. */
const FROM_CONTRACT = "isForwarded";
/** Sends the server functions' requests, each of which is found by its own name. */
const TRANSPORT = "src/lib/send-server-function.ts";

/** An address with its parameters made alike: "/api/admin/cvs/:id" is "/api/admin/cvs/param". */
function plain(path: string): string {
  return path.replaceAll(/:\w+/gu, "param");
}

function isUseServer(body: unknown): boolean {
  if (!isNode(body) || !Array.isArray(body["body"])) {
    return false;
  }

  return body["body"].some(
    (statement) => isNode(statement) && statement["directive"] === "use server",
  );
}

/** The name a function is known by in its file: its own, or that of the constant it ends up in. */
function declaredName(node: Node, above: readonly Node[]): string {
  const owner = above.find(
    (parent) => parent.type === "VariableDeclarator" || parent.type === "FunctionDeclaration",
  );

  return nameOf((owner ?? node)["id"]) ?? "(unnamed)";
}

function serverFunctions(file: string, program: Node): Found[] {
  // A whole file of server functions: nothing here says which, so it needs splitting up.
  if (isUseServer(program)) {
    return [{ kind: "server function", at: `${file}#*` }];
  }

  const names: string[] = [];

  walk(program, (node, above) => {
    if (FUNCTIONS.has(node.type) && isUseServer(node["body"])) {
      const name = declaredName(node, above);
      const again = names.filter((other) => other.split(":")[0] === name).length;

      names.push(again === 0 ? name : `${name}:${again + 1}`);
    }
  });

  return names.map((name) => ({ kind: "server function", at: `${file}#${name}` }));
}

/** The address a literal or template writes out; undefined for anything else. */
function writtenPath(node: unknown): string | undefined {
  if (!isNode(node)) {
    return undefined;
  }

  if (node.type === "Literal") {
    return typeof node["value"] === "string" ? node["value"] : undefined;
  }

  if (node.type !== "TemplateLiteral" || !Array.isArray(node["quasis"])) {
    return undefined;
  }

  const parts = node["quasis"].map((quasi: unknown) => {
    const value: unknown = isNode(quasi) ? quasi["value"] : undefined;

    return typeof value === "object" && value !== null && "cooked" in value
      ? String(value.cooked)
      : "";
  });

  return parts.join("param");
}

/** Which of the browser's ways to send a request this is, if any. */
function senderName(callee: unknown): string | undefined {
  const name = nameOf(callee);

  if (!isNode(callee) || name === undefined || !SENDERS.has(name)) {
    return undefined;
  }

  return callee.type === "Identifier" || BROWSER_GLOBALS.has(nameOf(callee["object"]) ?? "")
    ? name
    : undefined;
}

/** Addresses written by hand in the client's files, and requests they send. */
function clientCalls(file: string, program: Node): Found[] {
  const found: Found[] = [];

  walk(program, (node) => {
    const written = writtenPath(node);

    if (written !== undefined && /^\/(?:api|auth)\//u.test(written)) {
      found.push({ kind: "link", at: `${file} "${written}"`, path: written.split(/[?#]/u)[0] });
    }

    const name =
      node.type === "CallExpression" || node.type === "NewExpression"
        ? senderName(node["callee"])
        : undefined;

    if (name !== undefined && file !== TRANSPORT) {
      const first: unknown = Array.isArray(node["arguments"]) ? node["arguments"][0] : undefined;
      const address = writtenPath(first);

      // Another site's address has no contract here.
      if (address === undefined || !/^https?:\/\//u.test(address)) {
        found.push({ kind: "request", at: `${file} ${name}(…)`, path: address });
      }
    }
  });

  return found;
}

// ── The dispatcher ───────────────────────────────────────────────────────────

/** The path a pattern like /^\/api\/x\/([^/]+)$/ matches; undefined for a looser one. */
function patternPath(pattern: string): string | undefined {
  const path = pattern
    .replace(/^\^/u, "")
    .replace(/\$$/u, "")
    .replaceAll("([^/]+)", "param")
    .replaceAll(String.raw`\/`, "/")
    .replaceAll(String.raw`\.`, ".");

  return /^[\w/.-]+$/u.test(path) ? path : undefined;
}

function constantPath(value: unknown): string | undefined {
  if (isNode(value) && value.type === "Literal") {
    const regex: unknown = value["regex"];

    if (typeof regex === "object" && regex !== null && "pattern" in regex) {
      return patternPath(String(regex.pattern));
    }
  }

  return writtenPath(value);
}

/** Top-level constants of a file that hold a path or a pattern. */
function constantsOf(program: Node): Map<string, string> {
  const constants = new Map<string, string>();

  walk(program, (node) => {
    const name = nameOf(node["id"]);
    const path =
      node.type === "VariableDeclarator" && name !== undefined
        ? constantPath(node["init"])
        : undefined;

    if (name !== undefined && path !== undefined) {
      constants.set(name, path);
    }
  });

  return constants;
}

/** The files a file imports by a relative path, e.g. "src/server/request-admission.ts". */
function importsOf(file: string, program: Node): Set<string> {
  const files = new Set<string>();

  walk(program, (node) => {
    const source = node.type === "ImportDeclaration" ? writtenPath(node["source"]) : undefined;

    if (source?.startsWith(".") === true) {
      const path = new URL(source, `file:///${file}`).pathname.slice(1);

      files.add(/\.tsx?$/u.test(path) ? path : `${path}.ts`);
    }
  });

  return files;
}

/** What a dispatcher compares the request's path with. */
function comparedWith(node: Node): unknown {
  if (node.type === "SwitchCase") {
    return node["test"];
  }

  if (node.type === "BinaryExpression" && node["operator"] === "===") {
    if (nameOf(node["left"]) === "pathname") {
      return node["right"];
    }

    return nameOf(node["right"]) === "pathname" ? node["left"] : undefined;
  }

  if (
    node.type === "CallExpression" &&
    Array.isArray(node["arguments"]) &&
    node["arguments"].some((argument) => nameOf(argument) === "pathname")
  ) {
    const callee: unknown = node["callee"];

    // PATTERN.exec(pathname) compares with the pattern, isAuthPath(pathname) with a family.
    return isNode(callee) && callee.type === "MemberExpression" ? callee["object"] : callee;
  }

  return undefined;
}

/** Every path the dispatcher answers; `constants` holds the ones it imports. */
function routes(file: string, program: Node, constants: ReadonlyMap<string, string>): Found[] {
  const known = new Map([...constants, ...constantsOf(program)]);
  const found: Found[] = [];

  walk(program, (node) => {
    const compared = comparedWith(node);

    if (compared === undefined || compared === null) {
      return;
    }

    const name = nameOf(compared);

    if (name === FROM_CONTRACT) {
      return;
    }

    const path = name === undefined ? constantPath(compared) : (known.get(name) ?? FAMILIES[name]);

    found.push({ kind: "route", at: `${file} ${name ?? path ?? "(a check)"}`, path });
  });

  return found;
}

// ── Together ─────────────────────────────────────────────────────────────────

interface ReadFile {
  readonly file: string;
  readonly source: string;
  readonly program: Node;
  /** What the file offers or calls by itself; the dispatcher's routes need its imports too. */
  readonly found: readonly Found[];
}

const lastRead = new Map<string, ReadFile>();

/** Reads a file once for as long as its source stays the same: the tests compare web many times. */
function readFile(file: string, source: string): ReadFile {
  const last = lastRead.get(file);

  if (last?.source === source) {
    return last;
  }

  const program = parse(file, source);
  const found = [
    ...serverFunctions(file, program),
    ...(file.startsWith("src/server/") ? [] : clientCalls(file, program)),
  ];
  const read = { file, source, program, found };

  lastRead.set(file, read);
  return read;
}

/** Every operation web's source offers or calls. */
function findOperations(sources: Sources, endpoints: Readonly<Record<string, unknown>>): Found[] {
  const programs = [...sources].map(([file, source]) => readFile(file, source));
  const router = programs.find(({ file }) => file === ROUTER);
  const imported =
    router === undefined ? new Set<string>() : importsOf(router.file, router.program);
  const constants = new Map(
    programs
      .filter(({ file }) => imported.has(file))
      .flatMap(({ program }) => Array.from(constantsOf(program))),
  );

  for (const [name, value] of Object.entries(endpoints)) {
    if (typeof value === "string") {
      constants.set(name, value);
    }
  }

  return [
    ...Object.entries(endpoints).map(([name, value]) => ({
      kind: "link" as const,
      at: `endpoints ${name}`,
      path: endpointPath(value),
    })),
    ...programs.flatMap(({ file, program, found }) =>
      file === ROUTER ? found.concat(routes(file, program, constants)) : found,
    ),
  ];
}

/** An exported address, or what an exported address function makes of its parameters. */
function endpointPath(value: unknown): string | undefined {
  if (typeof value === "string") {
    return value;
  }

  if (typeof value !== "function") {
    return undefined;
  }

  const made: unknown = Reflect.apply(
    value,
    undefined,
    Array.from({ length: value.length }, () => "param"),
  );

  return typeof made === "string" ? made : undefined;
}

/** What is wrong: an operation without a contract, or a mapping that lost one of its ends. */
function checkOperations(
  found: readonly Found[],
  serverFunctionMap: Readonly<Record<string, string>>,
  operations: readonly Operation[],
): Problem[] {
  const ids = new Set(operations.map((operation) => operation.id));
  const paths = new Set(operations.map((operation) => plain(operation.path)));
  const offered = new Set(found.map((item) => item.at));

  const unmapped = found.flatMap((item): Problem[] => {
    const { kind, at, path } = item;

    if (kind === "server function") {
      return serverFunctionMap[at] === undefined
        ? [{ at, message: "This server function has no operation in the contract." }]
        : [];
    }

    if (path === undefined) {
      return [{ at, message: `The address of this ${kind} can't be read from the source.` }];
    }

    const covered = path.endsWith("/")
      ? [...paths].some((known) => known.startsWith(path))
      : paths.has(path);

    return covered ? [] : [{ at, message: `"${path}" has no operation in the contract.` }];
  });

  const stale = Object.entries(serverFunctionMap).flatMap(([at, id]): Problem[] => {
    if (!offered.has(at)) {
      return [{ at, message: "This entry's server function is gone; remove it." }];
    }

    return ids.has(id) ? [] : [{ at, message: `The contract has no operation "${id}".` }];
  });

  return [...unmapped, ...stale];
}

export { checkOperations, findOperations, plain };
export type { Found, Problem, Sources };
