import { resolve } from "node:path";

// The "unit" project of each package's Vitest config: rules checked in memory. What a
// test here may not load, a mistake in its list of files shows at once. Everything else
// belongs to "integration" or "dom" (README, "Tests").

/** A database, a DOM, a browser, a server, another process, or what needs one of them. */
const NOT_IN_UNIT_TESTS =
  /^(?:(?:node:)?(?:sqlite|child_process|http|http2|https|net|tls)|cloudflare:.*|(?:jsdom|axe-core|puppeteer-core|@cloudflare\/puppeteer|drizzle-orm|better-auth|unpdf|@testing-library\/.*|@tanstack\/.*)(?:\/.*)?)$/u;

/** The project for these files, relative to the package. */
export function unitProject(files: readonly string[]) {
  return {
    // None of the package's plugins: they compile pages and routes.
    extends: false as const,
    plugins: [
      {
        name: "unit-tests-only",
        enforce: "pre" as const,
        resolveId(id: string, importer?: string) {
          if (NOT_IN_UNIT_TESTS.test(id)) {
            throw new Error(
              `A unit test can't load "${id}" (from ${importer ?? "?"}); move it to integration.`,
            );
          }
          return null;
        },
      },
    ],
    test: {
      name: "unit",
      environment: "node" as const,
      include: [...files],
      setupFiles: [resolve(import.meta.dirname, "unit-setup.ts")],
    },
  };
}

/** For tests that start databases, servers or a DOM. See README, "Tests". */
export const INTEGRATION_LIMITS = { testTimeout: 30_000, hookTimeout: 30_000 };
