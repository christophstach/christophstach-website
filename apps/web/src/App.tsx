import "@christophstach/ui/styles";
import { getRequestEvent, isServer } from "@solidjs/web";
import { RouterProvider, createMemoryHistory } from "@tanstack/solid-router";
import { createAppRouter, type AppRouter } from "./router";

let browserRouter: AppRouter | undefined;

function resolveRouter(): AppRouter {
  if (isServer) {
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

  browserRouter ??= createAppRouter();
  return browserRouter;
}

export default function App() {
  const router = resolveRouter();

  return <RouterProvider router={router} />;
}
