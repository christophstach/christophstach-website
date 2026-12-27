import { resolve } from "node:path";
import solid from "@solidjs/vite-plugin";
import { createServer, isRunnableDevEnvironment } from "vite";

// Compile the same App and fixture routes for SSR in an isolated Node process.
// The jsdom test loads their browser builds through Vitest.
const server = await createServer({
  configFile: false,
  plugins: [solid({ ssr: true, solid: { hydratable: true } })],
  resolve: { alias: { "./routeTree.gen": resolve("tests/fixtures/router-tree.tsx") } },
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
try {
  const { ssr } = server.environments;
  if (ssr === undefined || !isRunnableDevEnvironment(ssr))
    throw new Error("Missing Vite SSR environment");
  const { renderPage } = await ssr.runner.import<typeof import("./router-ssr")>(
    "/tests/fixtures/router-ssr.tsx",
  );
  const pages = await Promise.all(process.argv.slice(2).map(renderPage));
  process.stdout.write(JSON.stringify(pages));
} finally {
  await server.close();
}
