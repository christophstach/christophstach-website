/// <reference types="node" />
import { defineConfig } from "vite";
import { fileRoutes } from "filesystem-routing/vite";
import { nitro } from "nitro/vite";
import solid from "@solidjs/vite-plugin";

const buildId = process.env.GITHUB_SHA ?? Date.now().toString(36);

export default defineConfig({
  plugins: [
    {
      name: "worker-builtins",
      resolveId: (id) => (id.startsWith("cloudflare:") ? { id, external: true } : null),
    },
    solid({
      // SSR with no entry files: the plugin wraps src/App.tsx in
      // src/Document.tsx. env.ts is picked up by convention.
      // Complete documents, not streams: head tags of async pages (titles, link
      // previews) must be in the first byte for crawlers, and a redirect while
      // rendering becomes a real 3xx.
      start: { middleware: "./src/middleware.ts", renderMode: "async" },
      ssr: true,
      // Dev-only: answers POST /__solid/diagnostics.
      diagnostics: true,
      serverFunctions: { serverSetup: "./src/server-config.ts", components: true },
      // Also compile the `?pick=` route modules fileRoutes emits.
      extensions: [".jsx", ".tsx"],
    }),
    // httpMethods: route modules may export GET/POST/... (API routes).
    fileRoutes({ httpMethods: true, types: true, serverComponents: true }),
    nitro({
      preset: "cloudflare-module",
      serverDir: false,
      plugins: ["./server/plugins/page-checks.ts"],
      routeRules: {
        "/about-me": { redirect: { to: "/", status: 301 } },
        "/api/**": { headers: { "X-Robots-Tag": "noindex" } },
        "/auth/**": { headers: { "X-Robots-Tag": "noindex" } },
        "/cv-print": { headers: { "X-Robots-Tag": "noindex, nofollow" } },
        "/admin/**": { headers: { "X-Robots-Tag": "noindex, nofollow" } },
        "/login": { headers: { "X-Robots-Tag": "noindex, nofollow" } },
        "/images/**": {
          headers: { "Cache-Control": "public, max-age=604800, stale-while-revalidate=2592000" },
        },
        "/favicon.svg": {
          headers: { "Cache-Control": "public, max-age=604800, stale-while-revalidate=2592000" },
        },
      },
    }),
  ],
  define: {
    __BUILD_ID__: JSON.stringify(buildId),
  },
  server: {
    port: 3000,
  },
  build: {
    target: "baseline-widely-available",
  },
});
