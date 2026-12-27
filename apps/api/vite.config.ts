/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import { INTEGRATION_LIMITS, unitProject } from "../../tools/unit-project.ts";

const UNIT = [
  "tests/deployment-settings.test.ts",
  "tests/posting-score.test.ts",
  "tests/scheduled-page-checks.test.ts",
  "tests/url-ssrf.test.ts",
];

// One module for the Worker; what Cloudflare and Node bring stays outside.
export default defineConfig({
  plugins: [
    {
      // For the tests, which mock them; the build has them external below.
      name: "worker-builtins",
      resolveId: (id) => (id.startsWith("cloudflare:") ? { id, external: true } : null),
    },
  ],
  build: {
    ssr: "src/worker.ts",
    target: "esnext",
    rolldownOptions: { external: [/^cloudflare:/u, /^node:/u] },
  },
  ssr: { target: "webworker", noExternal: true },
  test: {
    projects: [
      unitProject(UNIT),
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/**/*.test.ts"],
          exclude: UNIT,
          ...INTEGRATION_LIMITS,
        },
      },
    ],
  },
});
