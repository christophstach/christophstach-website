/// <reference types="node" />
/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import solid from "@solidjs/vite-plugin";
import { INTEGRATION_LIMITS, unitProject } from "../../tools/unit-project.ts";

const UNIT = [
  "tests/career.test.ts",
  "tests/cookies.test.ts",
  "tests/format.test.ts",
  "tests/request-admission.test.ts",
  "tests/send-server-function.test.ts",
  "tests/site.test.ts",
  "tests/stage.test.ts",
];

export default defineConfig({
  plugins: [
    {
      name: "worker-builtins",
      resolveId: (id) => (id.startsWith("cloudflare:") ? { id, external: true } : null),
    },
    tanstackRouter({
      target: "solid",
      autoCodeSplitting: true,
      routesDirectory: "./src/routes",
      generatedRouteTree: "./src/routeTree.gen.ts",
    }),
    solid({
      start: {
        middleware: "./src/middleware.ts",
        clientSetup: "./src/client-setup.ts",
        renderMode: "async",
      },
      ssr: true,
      solid: { hydratable: true },
      diagnostics: true,
      serverFunctions: { components: true },
    }),
  ],
  resolve: {
    dedupe: ["solid-js", "@solidjs/web", "@tanstack/solid-router"],
  },
  server: {
    port: 3000,
  },
  build: {
    target: "baseline-widely-available",
  },
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: {
              // Every page starts with the framework and the routes' own small modules: one file
              // each instead of some thirty. What a route shows stays in a chunk of its own.
              groups: [
                {
                  name: "vendor",
                  test: /[\\/]node_modules[\\/](?:solid-js|@solidjs|@tanstack)[\\/]/u,
                },
                {
                  name: "routes",
                  test: /[\\/]src[\\/]routes[\\/][^?]+\.tsx$/u,
                  // Else what the routes import for their pages would come along.
                  includeDependenciesRecursively: false,
                },
              ],
            },
          },
        },
      },
    },
  },
  test: {
    projects: [
      unitProject(UNIT),
      {
        extends: true,
        test: {
          name: "integration",
          environment: "node",
          include: ["tests/**/*.test.ts"],
          exclude: UNIT,
          ...INTEGRATION_LIMITS,
        },
      },
      {
        extends: true,
        test: {
          name: "dom",
          environment: "jsdom",
          include: ["tests/**/*.test.tsx"],
          ...INTEGRATION_LIMITS,
        },
      },
    ],
  },
});
