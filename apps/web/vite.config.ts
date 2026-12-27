/// <reference types="node" />
/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import solid from "@solidjs/vite-plugin";

const buildId = process.env.GITHUB_SHA ?? Date.now().toString(36);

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
      start: { middleware: "./src/middleware.ts", renderMode: "async" },
      ssr: true,
      solid: { hydratable: true },
      diagnostics: true,
      serverFunctions: { components: true },
    }),
  ],
  resolve: {
    dedupe: ["solid-js", "@solidjs/web", "@tanstack/solid-router"],
  },
  define: {
    __BUILD_ID__: JSON.stringify(buildId),
  },
  server: {
    port: 3000,
  },
  build: {
    target: "baseline-widely-available",
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "client",
          environment: "jsdom",
          include: ["tests/**/*.test.tsx"],
        },
      },
      {
        extends: true,
        test: {
          name: "server",
          environment: "node",
          include: ["tests/**/*.test.ts"],
        },
      },
    ],
  },
});
