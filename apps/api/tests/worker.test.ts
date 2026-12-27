import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { OPERATIONS } from "@christophstach/contracts";
import { HttpApi, type HttpApiGroup } from "effect/http-api";
import { expect, it, vi } from "vitest";
import { AREAS } from "../src/api.ts";
import worker from "../src/worker.ts";

vi.mock("../src/env.ts", async () => ({ env: (await import("./fixtures/env.ts")).testEnv }));
vi.mock("../src/bindings.ts", () => ({ getBindings: async () => ({}) }));

const context = { waitUntil: vi.fn<(work: Promise<unknown>) => void>() };

/** An area's operations, e.g. "adminReads.profile GET /api/admin/profile". */
function operationsOf<Id extends string, Groups extends HttpApiGroup.Constraint>(
  area: HttpApi.HttpApi<Id, Groups>,
): string[] {
  const found: string[] = [];

  HttpApi.reflect(area, {
    onGroup: () => {},
    onEndpoint: ({ group, endpoint }) => {
      found.push(`${group.identifier}.${endpoint.identifier} ${endpoint.method} ${endpoint.path}`);
    },
  });

  return found;
}

it.each([
  ["GET", "/"],
  ["GET", "/api/admin"],
  ["POST", "/api/admin/session"],
])("serves nothing at %s %s, in the contract's words", async (method, path) => {
  const response = await worker.fetch(
    new Request(`https://christophstach.dev${path}`, { method }),
    {},
    context,
  );

  expect(response.status).toBe(404);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual({ _tag: "NotFoundError", message: "Not found." });
});

it("leaves the schedule to one Worker: both can run it, the stack gives one the crons", () => {
  const stack = readFileSync(
    resolve(import.meta.dirname, "../../../infra/src/alchemy.run.ts"),
    "utf8",
  );

  expect(worker).toHaveProperty("scheduled");
  expect(stack.match(/\bcrons\b/gu)).toHaveLength(1);
});

it("answers each operation in one area only, as the contract has it", () => {
  const { auth, profile, cv, applications, collectors } = AREAS;
  const served = [
    ...operationsOf(auth),
    ...operationsOf(profile),
    ...operationsOf(cv),
    ...operationsOf(applications),
    ...operationsOf(collectors),
  ];
  const declared = OPERATIONS.filter(({ worker: owner }) => owner === "api").map(
    ({ id, method, path }) => `${id} ${method} ${path}`,
  );

  expect(new Set(served).size).toBe(served.length);
  expect(served.toSorted()).toEqual(declared.toSorted());
});
