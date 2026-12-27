import { createRouter, type RouterHistory } from "@tanstack/solid-router";
import { resolveScriptNonce } from "./lib/script-nonce";
import { routeTree } from "./routeTree.gen";

export function createAppRouter(history?: RouterHistory) {
  const nonce = resolveScriptNonce();

  return createRouter({
    routeTree,
    ...(history === undefined ? {} : { history }),
    defaultPreload: "intent",
    scrollRestoration: true,
    // The router writes an inline script that restores the scroll position before hydration.
    ...(nonce === undefined ? {} : { ssr: { nonce } }),
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module "@tanstack/solid-router" {
  interface Register {
    router: AppRouter;
  }
}
