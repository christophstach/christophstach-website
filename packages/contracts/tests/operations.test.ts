import { describe, expect, it } from "vitest";
import * as endpoints from "../src/data/endpoints.ts";
import { OPERATIONS } from "../src/index.ts";
import { checkOperations, findOperations } from "../tools/operations.ts";
import { SERVER_FUNCTIONS } from "../tools/server-functions.ts";
import { readWebSources } from "../tools/web-sources.ts";

const web = readWebSources();

/** The problems with one more file in web, or with one of its files changed. */
function problemsWith(file: string, source: string, exported: Record<string, unknown> = endpoints) {
  const found = findOperations(new Map([...web, [file, source]]), exported);

  return checkOperations(found, SERVER_FUNCTIONS, OPERATIONS).map(({ at }) => at);
}

const shredPath = (id: string) => `/api/admin/shred/${id}`;

describe("the operation inventory", () => {
  it("covers every operation in web", () => {
    const found = findOperations(web, endpoints);

    expect(checkOperations(found, SERVER_FUNCTIONS, OPERATIONS)).toEqual([]);
    // What the source holds today, so a finder that stops finding doesn't pass.
    expect(found.filter(({ kind }) => kind === "server function")).toHaveLength(
      Object.keys(SERVER_FUNCTIONS).length,
    );
    expect(new Set(found.filter(({ kind }) => kind === "route").map(({ path }) => path))).toEqual(
      // The API's own addresses come from the contract (web's forward.test.ts names them).
      new Set(["/about-me", "/api/auth/", "/robots.txt"]),
    );
  });

  it("names every operation once, under one address", () => {
    expect(new Set(OPERATIONS.map(({ id }) => id)).size).toBe(OPERATIONS.length);
    expect(new Set(OPERATIONS.map(({ method, path }) => `${method} ${path}`)).size).toBe(
      OPERATIONS.length,
    );
  });

  it.each([
    [
      "a wrapped server function",
      `export const shred = adminAction("cv.shred", async (id: string) => { "use server"; });`,
      "src/lib/admin/new.ts#shred",
    ],
    [
      "a plain server function",
      `export async function shred() { "use server"; }`,
      "src/lib/admin/new.ts#shred",
    ],
    ["a file of server functions", `"use server"; export async function shred() {}`, "#*"],
    ["a request", `await fetch("/api/shred", { method: "POST" });`, "fetch(…)"],
    ["a request to a computed address", `await window.fetch(address);`, "fetch(…)"],
    ["a link", "const href = `/api/admin/shred/${id}`;", "/api/admin/shred/param"],
  ])("fails for %s without a contract", (_name, source, at) => {
    const problems = problemsWith("src/lib/admin/new.ts", source);

    expect(problems.some((problem) => problem.includes(at))).toBe(true);
  });

  it("fails for a second server function under a name that has one", () => {
    const file = "src/lib/admin/session.ts";
    const source = `${web.get(file)}\nfunction other() { function clearSession() { "use server"; } }
      const x = { clearSession: async function () { "use server"; } };`;

    expect(problemsWith(file, source)).toEqual([`${file}#other`, `${file}#x`]);
  });

  it.each([
    ["a switch case", `switch (pathname) { case "/api/shred": break; }`],
    ["a comparison", `if (pathname === "/api/shred") {}`],
    ["a pattern", String.raw`const P = /^\/api\/shred\/([^/]+)$/u; P.exec(pathname);`],
    ["a pattern too loose to read", String.raw`const P = /^\/api\/(.*)/u; P.exec(pathname);`],
    ["a check it doesn't know", `if (isShredPath(pathname)) {}`],
    ["a check like the contract's own", `if (isForwardedToo(method, pathname)) {}`],
  ])("fails for a dispatched route in %s", (_name, addition) => {
    const router = "src/server/api/router.ts";

    expect(problemsWith(router, `${web.get(router)}\n${addition}`)).toHaveLength(1);
  });

  it("fails for an exported address nothing answers", () => {
    expect(problemsWith("src/empty.ts", "", { ...endpoints, shred: shredPath })).toEqual([
      "endpoints shred",
    ]);
  });

  it("fails for a mapping that lost its function or its operation", () => {
    const found = findOperations(web, endpoints);
    const map = {
      ...SERVER_FUNCTIONS,
      "src/gone.ts#gone": "adminReads.cvs",
      "src/lib/admin/cvs.ts#saveAdminCv": "adminWrites.nothing",
    };

    expect(checkOperations(found, map, OPERATIONS).map(({ at }) => at)).toEqual([
      "src/lib/admin/cvs.ts#saveAdminCv",
      "src/gone.ts#gone",
    ]);
  });
});
