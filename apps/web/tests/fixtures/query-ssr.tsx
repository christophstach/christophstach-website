import { setTimeout as delay } from "node:timers/promises";
import {
  createRequestEvent,
  generateHydrationScript,
  getRequestEvent,
  renderToStream,
} from "@solidjs/web";
import { provideRequestEvent } from "@solidjs/web/storage";
import { createPage } from "./query-page";

/** Renders the page as one user; answers its HTML and the reads it asked for. */
export async function renderAs(user: string): Promise<{ html: string; asked: string[] }> {
  const event = createRequestEvent(new Request(new URL(`/${user}`, "http://localhost")));
  const asked: string[] = [];
  const Page = createPage(async (name) => {
    asked.push(name);
    const url = getRequestEvent()?.request.url;
    await delay(5);
    return [`${name} of ${url === undefined ? "nobody" : new URL(url).pathname.slice(1)}`];
  });
  const html = await provideRequestEvent(
    event,
    async () => generateHydrationScript() + (await renderToStream(() => <Page />)),
  );
  return { html, asked };
}
