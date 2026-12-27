import { buildCsp } from "./csp.ts";

// A cached page is a template, never a response: its scripts carry the nonce it was rendered
// with, which no visitor is sent. This header records that nonce and how many tags carry it.
const TEMPLATE_HEADER = "X-Page-Template";
const TEMPLATE_PATTERN = /^v1; nonce=([\da-f-]{36}); tags=([1-9]\d*)$/u;

// Headers that describe the stored copy, or bytes the rewrite has changed.
const STORED_HEADERS = [
  TEMPLATE_HEADER,
  "Age",
  "Content-Encoding",
  "Content-Length",
  "Content-Security-Policy",
  "ETag",
  "Last-Modified",
];

interface Authorized {
  html: string;
  tags: number;
}

/** Give the tags rendered with one nonce another. The parser only reports real start tags, so
 * text, attribute values and script bodies that look like a nonce stay as they are. */
async function replaceNonce(page: Response, from: string, to: string): Promise<Authorized> {
  let tags = 0;
  const handler = {
    element(element: Element) {
      if (element.getAttribute("nonce") === from) {
        element.setAttribute("nonce", to);
        tags += 1;
      }
    },
  };
  // Links carry it too: Solid preloads its modules with the script nonce.
  const rewriter = new HTMLRewriter().on("script[nonce]", handler).on("link[nonce]", handler);
  // Read to the end before anything is sent, so a failure can still fall back.
  const html = await rewriter.transform(new Response(page.body)).text();
  return { html, tags };
}

function withoutStoredHeaders(source: Headers): Headers {
  const headers = new Headers(source);
  for (const name of STORED_HEADERS) {
    headers.delete(name);
  }
  return headers;
}

function deliver(html: string, source: Headers, nonce: string): Response {
  const headers = withoutStoredHeaders(source);
  headers.set("Content-Security-Policy", buildCsp(nonce));
  // The page is one visitor's: no shared cache may hand its nonce to another.
  headers.set("Cache-Control", "private, max-age=0, must-revalidate");
  return new Response(html, { headers });
}

/** A fresh render as a template to store and a response with its own nonce. Without a template
 * the response keeps the nonce it was rendered with, which is then stored nowhere. */
export async function splitRender(
  rendered: Response,
  renderNonce: string,
): Promise<{ response: Response; template?: Response }> {
  const html = await rendered.text();
  const nonce = crypto.randomUUID();
  const page = await replaceNonce(new Response(html), renderNonce, nonce).catch(() => undefined);
  if (page === undefined || page.tags === 0) {
    return { response: deliver(html, rendered.headers, renderNonce) };
  }

  const headers = withoutStoredHeaders(rendered.headers);
  headers.set("Cache-Control", "public, max-age=86400");
  headers.set(TEMPLATE_HEADER, `v1; nonce=${renderNonce}; tags=${page.tags}`);
  return {
    response: deliver(page.html, rendered.headers, nonce),
    template: new Response(html, { headers }),
  };
}

/** A stored template as a response with its own nonce; undefined when the entry is unusable. */
export async function deliverTemplate(template: Response): Promise<Response | undefined> {
  const [, renderNonce, tags] =
    TEMPLATE_PATTERN.exec(template.headers.get(TEMPLATE_HEADER) ?? "") ?? [];
  if (renderNonce === undefined) {
    return undefined;
  }
  const nonce = crypto.randomUUID();
  const page = await replaceNonce(template, renderNonce, nonce).catch(() => undefined);
  return page === undefined || page.tags !== Number(tags)
    ? undefined
    : deliver(page.html, template.headers, nonce);
}
