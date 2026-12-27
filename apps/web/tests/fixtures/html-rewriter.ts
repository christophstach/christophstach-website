import { JSDOM } from "jsdom";

interface RewriterElement {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
}

interface RewriterHandlers {
  element(element: RewriterElement): void;
}

/**
 * The part of workerd's HTMLRewriter the page cache uses, for tests in Node. jsdom's parser
 * finds the start tags, and only their attributes change; every other byte stays.
 */
export class LocalHtmlRewriter {
  private readonly handlers: (readonly [selector: string, handlers: RewriterHandlers])[] = [];

  on(selector: string, handlers: RewriterHandlers): this {
    this.handlers.push([selector, handlers]);
    return this;
  }

  transform(response: Response): Response {
    const { handlers } = this;
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          controller.enqueue(new TextEncoder().encode(rewrite(await response.text(), handlers)));
          controller.close();
        } catch (error) {
          controller.error(error);
        }
      },
    });
    return new Response(body, response);
  }
}

function rewrite(html: string, handlers: LocalHtmlRewriter["handlers"]): string {
  const dom = new JSDOM(html, { includeNodeLocations: true });
  const edits: { start: number; end: number; text: string }[] = [];
  for (const [selector, handler] of handlers) {
    for (const element of dom.window.document.querySelectorAll(selector)) {
      handler.element({
        getAttribute: (name) => element.getAttribute(name),
        setAttribute: (name, value) => {
          const place = dom.nodeLocation(element)?.attrs?.[name];
          if (place === undefined) {
            throw new TypeError(`No ${name} attribute in the source of ${selector}`);
          }
          edits.push({
            start: place.startOffset,
            end: place.endOffset,
            text: `${name}="${value.replaceAll('"', "&quot;")}"`,
          });
        },
      });
    }
  }
  let result = html;
  for (const { start, end, text } of edits.toSorted((a, b) => b.start - a.start)) {
    result = result.slice(0, start) + text + result.slice(end);
  }
  return result;
}
