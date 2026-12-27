import "@christophstach/ui/styles";
import { getRequestEvent, isServer } from "@solidjs/web";
import { RouterProvider, createMemoryHistory } from "@tanstack/solid-router";
import { createAppRouter, type AppRouter } from "./router";
import { createMemo } from "solid-js";

/** A router per request: two visitors' renders never share one. */
function requestRouter(): AppRouter {
  const requestUrl = getRequestEvent()?.request.url;
  const initialPath =
    requestUrl === undefined
      ? "/"
      : (() => {
          const url = new URL(requestUrl);
          return `${url.pathname}${url.search}${url.hash}`;
        })();

  return createAppRouter(createMemoryHistory({ initialEntries: [initialPath] }));
}

/** The browser's only router. */
function browserRouter(): () => AppRouter {
  const router = createAppRouter();
  return () => router;
}

// In the browser the router is made as this module loads, before hydrate(). Its constructor
// takes over the server's matches by writing to its stores, and for whatever hydrates later (a
// route waits for its chunk) Solid keeps the values from before a write made while hydrating:
// a router made in App had no matches there, and the page was rendered anew over the server's.
const resolveRouter = isServer ? requestRouter : browserRouter();

export default function App() {
  // In a memo, not in the component body: a router's constructor reads its own stores, and
  // RouterProvider takes the router as a fixed value.
  const page = createMemo(() => {
    const router = resolveRouter();
    return <RouterProvider router={router} />;
  });

  return <>{page()}</>;
}
