import solid from "@solidjs/vite-plugin";
import { createServer, isRunnableDevEnvironment } from "vite";

// Renders the query page for the given users at the same time, with the server build of
// Solid; the jsdom test has the browser's.
const server = await createServer({
  configFile: false,
  plugins: [solid({ ssr: true, solid: { hydratable: true } })],
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
try {
  const { ssr } = server.environments;
  if (ssr === undefined || !isRunnableDevEnvironment(ssr))
    throw new Error("Missing Vite SSR environment");
  const { renderAs } = await ssr.runner.import<typeof import("./query-ssr")>(
    "/tests/fixtures/query-ssr.tsx",
  );
  const pages = await Promise.all(process.argv.slice(2).map(renderAs));
  process.stdout.write(JSON.stringify(pages));
} finally {
  await server.close();
}
