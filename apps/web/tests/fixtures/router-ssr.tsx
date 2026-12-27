import { createRequestEvent, generateHydrationScript, renderToStream } from "@solidjs/web";
import { provideRequestEvent } from "@solidjs/web/storage";
import manifest from "virtual:solid-manifest";
import App from "../../src/App";

export function renderPage(path: string) {
  const event = createRequestEvent(new Request(new URL(path, "http://localhost")));
  return provideRequestEvent(
    event,
    async () => generateHydrationScript() + (await renderToStream(() => <App />, { manifest })),
  );
}
