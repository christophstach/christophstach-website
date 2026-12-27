import { allPublicPaths } from "@christophstach/api/cv/public-paths";
import { purgePublicCache } from "@christophstach/api/print/purge";
import apiWorker from "@christophstach/api/worker";
import { Schema } from "effect";
import { JSDOM } from "jsdom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ownerCookie, signIn } from "../../api/tests/fixtures/admin-client.ts";
import { LocalD1, migratedDatabase } from "../../api/tests/fixtures/local-d1.ts";
import { callApi } from "../src/server/private-api.ts";
import { withPublicCache } from "../src/server/edge-cache.ts";
import { renderRoute } from "./fixtures/document-ssr.tsx";
import { LocalHtmlRewriter } from "./fixtures/html-rewriter.ts";
import { type Render, visit } from "./fixtures/visit.ts";

// The id the stack gives both Workers.
const BUILD_ID = "web-build";
const state = vi.hoisted(() => {
  const db: { DB?: unknown } = {};
  const site: { APP_STAGE: string; WEB_BUILD_ID: string; API?: unknown } = {
    APP_STAGE: "production",
    WEB_BUILD_ID: "web-build",
  };
  return { db, site };
});
vi.mock("/@id/cloudflare:workers", () => ({ env: state.site }));
vi.mock("@christophstach/api/bindings", () => ({ getBindings: async () => state.db }));
vi.mock("@christophstach/api/env", async () => ({
  env: (await import("../../api/tests/fixtures/env.ts")).testEnv,
}));
const sqlite = migratedDatabase();
state.db.DB = new LocalD1(sqlite);
state.site.API = {
  fetch: (request: Request) => apiWorker.fetch(request, {}, { waitUntil: () => {} }),
};

const origin = "https://christophstach.dev";
const pdf = "/christoph-stach-cv.pdf";

const decodePurge = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Struct({ files: Schema.Array(Schema.String) })),
);

/** Purges as a change in the admin does. */
function purge({ url: base }: Request, paths: readonly string[]): Promise<void> {
  const { signal } = new AbortController();
  return purgePublicCache({
    base,
    paths,
    webBuild: BUILD_ID,
    zone: "zone",
    token: "secret",
    signal,
  });
}

function memoryCache() {
  const values = new Map<string, Response>();
  return {
    values,
    match: (key: Request) => Promise.resolve(values.get(key.url)?.clone()),
    put: (key: Request, response: Response) => {
      values.set(key.url, response);
      return Promise.resolve();
    },
    delete: (key: Request) => Promise.resolve(values.delete(key.url)),
  };
}

describe("edge-cache", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("caches public PDFs with client revalidation and skips private or noncanonical requests", async () => {
    const cache = memoryCache();
    const { values } = cache;
    let renders = 0;
    const render = () =>
      Promise.resolve(
        new Response(String(++renders), { headers: { "content-type": "application/pdf" } }),
      );
    const request = new Request(origin + pdf);
    const first = await withPublicCache(request, render, cache);
    expect(first.headers.get("cache-control") ?? "").toMatch(/must-revalidate/u);
    expect(await (await withPublicCache(request, render, cache)).text()).toBe("1");

    await Promise.all(
      [
        new Request(`${origin}/api/admin/cv/test`),
        new Request(`${origin}${pdf}?variant=1`),
        new Request(origin + pdf, { method: "POST" }),
        new Request(origin + pdf, {
          headers: { cookie: "color-mode=dark; better-auth.session_token=secret" },
        }),
        new Request(origin + pdf, {
          headers: { cookie: "__Secure-better-auth.session_token=secret" },
        }),
        new Request(origin + pdf, { headers: { authorization: "Bearer token" } }),
      ].map(async (skip) => {
        expect(await (await withPublicCache(skip, render, cache)).text()).not.toBe("1");
      }),
    );

    // A page from another build must never be served: its scripts are gone.
    expect([...values.keys()]).toEqual([`${origin}${pdf}?build=${BUILD_ID}`]);
    values.clear();

    await Promise.all(
      [
        new Response("retry", { status: 503 }),
        new Response("login", { headers: { "content-type": "text/html" } }),
        new Response("secret", {
          headers: { "content-type": "application/pdf", "set-cookie": "user=1" },
        }),
        new Response("private", {
          headers: { "content-type": "application/pdf", "cache-control": "private" },
        }),
      ].map(async (response) => {
        await withPublicCache(request, () => Promise.resolve(response), cache);
      }),
    );
    expect(values.size).toBe(0);
  });

  it("purges globally targeting the current hostname and fails on a rejected purge", async () => {
    const request = new Request("https://staging.christophstach.dev/admin");
    vi.spyOn(globalThis, "fetch").mockImplementation((url, init) => {
      expect(url).toBe("https://api.cloudflare.com/client/v4/zones/zone/purge_cache");
      expect(init?.body).toBe(
        JSON.stringify({ files: [`https://staging.christophstach.dev${pdf}?build=${BUILD_ID}`] }),
      );
      return Promise.resolve(Response.json({ success: false }));
    });

    await expect(purge(request, [pdf])).rejects.toThrow(/purge failed/u);
  });
});

/** The response's text and nonces, after checking that its policy covers every script. */
async function readDocument(response: Response) {
  const html = await response.text();
  const policy = response.headers.get("content-security-policy") ?? "";
  const nonces = [...policy.matchAll(/'nonce-([^']+)'/gu)].map((match) => match[1]);
  expect(nonces).toHaveLength(1);
  const [nonce = ""] = nonces;
  const scripts = [...new JSDOM(html).window.document.querySelectorAll("script")];
  expect(scripts.length).toBeGreaterThan(0);
  expect(new Set(scripts.map((script) => script.nonce))).toEqual(new Set([nonce]));
  return { html, nonce };
}

const htmlHeaders = { "content-type": "text/html; charset=utf-8" };

/** A page whose content is `text`, with a script and a module preload the policy covers. */
const page =
  (text = "Hello"): Render =>
  (nonce) =>
    new Response(
      `<!DOCTYPE html><html><head><script nonce="${nonce}">1</script>` +
        `<link rel="modulepreload" href="/a.js" nonce="${nonce}"></head><body>${text}</body></html>`,
      { headers: htmlHeaders },
    );
const home = (headers?: HeadersInit) => new Request(`${origin}/`, headers ? { headers } : {});

// The worst case: content that knows the nonce the template is stored with.
const hostile = (nonce: string) =>
  [
    `<p title='<script nonce="${nonce}">'>nonce="${nonce}" &lt;script nonce="${nonce}"&gt;</p>`,
    `<!-- <script nonce="${nonce}"></script> -->`,
    `<textarea><script nonce="${nonce}"></script></textarea>`,
    `<div nonce="${nonce}" data-nonce="${nonce}"></div>`,
    '<script nonce="guess">alert(1)</script><script nonce="">alert(2)</script>',
  ].join("");
const unreachable: Render = () => {
  throw new Error("The request reached the page render.");
};

describe("cached pages", () => {
  let cache = memoryCache();

  beforeEach(() => {
    cache = memoryCache();
    vi.stubGlobal("caches", { default: cache });
    vi.stubGlobal("HTMLRewriter", LocalHtmlRewriter);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // The first render compiles the whole app, which is slow on a busy machine.
  it.each(["/", "/curriculum"])(
    "serves %s from one render with a nonce per visit",
    async (path) => {
      const render = vi.fn<Render>(
        async (nonce) => new Response(await renderRoute(path, nonce), { headers: htmlHeaders }),
      );
      const first = await readDocument(await visit(new Request(origin + path), render));
      const second = await readDocument(await visit(new Request(origin + path), render));

      expect(render).toHaveBeenCalledOnce();
      expect(second.nonce).not.toBe(first.nonce);
      // The router's inline script, which gets its nonce from the router's options.
      expect(first.html).toMatch(/<script[^>]*class="\$tsr"/u);
      expect(first.html).not.toContain(render.mock.calls[0]?.[0]);
      expect(second.html.replaceAll(second.nonce, first.nonce)).toBe(first.html);
    },
    30_000,
  );

  it("keeps the template's nonce and metadata out of every response", async () => {
    let renderNonce = "";
    const render: Render = (nonce) => {
      renderNonce = nonce;
      return new Response(`<script nonce="${nonce}"></script><link nonce="${nonce}">`, {
        headers: {
          ...htmlHeaders,
          etag: '"rendered"',
          "last-modified": "Sat, 26 Dec 2026 10:00:00 GMT",
          "content-length": "1",
        },
      });
    };
    const miss = await visit(home(), render);
    const hit = await visit(home(), unreachable);

    const stored = [...cache.values.values()];
    expect(stored).toHaveLength(1);
    expect(stored[0]?.headers.get("x-page-template")).toBe(`v1; nonce=${renderNonce}; tags=2`);
    expect(stored[0]?.headers.has("content-security-policy")).toBe(false);

    for (const response of [miss, hit]) {
      expect(JSON.stringify([...response.headers])).not.toContain(renderNonce);
      for (const name of ["x-page-template", "etag", "last-modified", "content-length"]) {
        expect(response.headers.has(name), name).toBe(false);
      }
      expect(response.headers.get("cache-control")).toBe("private, max-age=0, must-revalidate");
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    }
    const documents = [await readDocument(miss), await readDocument(hit)];
    for (const { html, nonce } of documents) {
      expect(html).toBe(`<script nonce="${nonce}"></script><link nonce="${nonce}">`);
      expect(nonce).not.toBe(renderNonce);
    }
  });

  it("leaves text that looks like the nonce alone", async () => {
    let expected = "";
    const render: Render = (nonce) => {
      expected = hostile(nonce);
      return page(`${expected}<script nonce="${nonce}">"nonce=\\"${nonce}\\""</script>`)(nonce);
    };
    const responses = [await visit(home(), render), await visit(home(), render)];

    const documents = await Promise.all(
      responses.map(async (response) => ({
        policy: response.headers.get("content-security-policy") ?? "",
        html: await response.text(),
      })),
    );
    for (const { policy, html } of documents) {
      expect(html).toContain(expected);
      const authorized = [
        ...new JSDOM(html).window.document.querySelectorAll<HTMLScriptElement>("script"),
      ].filter((script) => script.nonce !== "" && policy.includes(`'nonce-${script.nonce}'`));
      expect(authorized.map((script) => script.textContent)).toEqual([
        "1",
        expect.stringMatching(/^"nonce=/u),
      ]);
    }
  });

  it.each<[string, (stored: Response, html: string) => Response]>([
    ["has no metadata", (_, html) => new Response(html, { headers: htmlHeaders })],
    [
      "has another format",
      (stored, html) => {
        const headers = new Headers(stored.headers);
        headers.set("x-page-template", "v0; nonce=1");
        return new Response(html, { headers });
      },
    ],
    ["is cut short", (stored, html) => new Response(html.slice(0, 100), stored)],
    ["is empty", (stored) => new Response("", stored)],
  ])("renders anew when the entry %s", async (_name, damage) => {
    await visit(home(), page("old"));
    const [[key, stored] = []] = [...cache.values];
    if (key === undefined || stored === undefined) {
      throw new TypeError("The page wasn't cached.");
    }
    cache.values.set(key, damage(stored, await stored.clone().text()));

    // A render that can't be cached must not leave the damaged entry behind either.
    const failed = await visit(home(), () => new Response("down", { status: 503 }));
    expect(failed.status).toBe(503);
    expect(cache.values.size).toBe(0);

    cache.values.set(key, damage(stored, await stored.clone().text()));
    const render = vi.fn<Render>(page("new"));
    const fresh = await readDocument(await visit(home(), render));
    const warm = await readDocument(await visit(home(), render));
    expect(render).toHaveBeenCalledOnce();
    expect(fresh.html).toContain("new");
    expect(warm.html).toContain("new");
    expect(warm.nonce).not.toBe(fresh.nonce);
  });

  it("falls back to uncached renders when pages can't be rewritten", async () => {
    vi.stubGlobal(
      "HTMLRewriter",
      class extends LocalHtmlRewriter {
        override transform(): Response {
          throw new TypeError("Parser error");
        }
      },
    );
    const render = vi.fn<Render>(page());
    const first = await readDocument(await visit(home(), render));
    const second = await readDocument(await visit(home(), render));
    expect(render).toHaveBeenCalledTimes(2);
    expect(second.nonce).not.toBe(first.nonce);
    expect(cache.values.size).toBe(0);
  });

  it("renders private and noncanonical requests on their own", async () => {
    await visit(home(), page("shared"));
    const requests = [
      home({ cookie: "color-mode=dark; better-auth.session_token=secret" }),
      home({ cookie: "__Secure-better-auth.session_token=secret" }),
      home({ authorization: "Bearer token" }),
      new Request(`${origin}/?build=${BUILD_ID}`),
      new Request(`${origin}/privacy-policy`),
    ];
    const documents = await Promise.all(
      requests.map(async (request) => readDocument(await visit(request, page("own")))),
    );
    for (const { html } of documents) {
      expect(html).toContain("own");
    }
    expect(new Set(documents.map(({ nonce }) => nonce)).size).toBe(requests.length);
    expect([...cache.values.keys()]).toEqual([`${origin}/?build=${BUILD_ID}`]);

    const shared = await readDocument(await visit(home({ cookie: "color-mode=dark" }), page()));
    expect(shared.html).toContain("shared");
  });

  it("never stores a page that is private, sets a cookie or failed", async () => {
    const variants: ResponseInit[] = [
      { headers: { ...htmlHeaders, "cache-control": "private" } },
      { headers: { ...htmlHeaders, "cache-control": "no-store" } },
      { headers: { ...htmlHeaders, "set-cookie": "user=1" } },
      { headers: htmlHeaders, status: 404 },
    ];
    await Promise.all(
      variants.map(async (init) => {
        const render: Render = async (nonce) =>
          new Response(await (await page()(nonce)).text(), init);
        await readDocument(await visit(home(), render));
      }),
    );
    expect(cache.values.size).toBe(0);
  });

  it("doesn't serve a page to another build", async () => {
    await visit(home(), page("this build"));
    vi.resetModules();
    state.site.WEB_BUILD_ID = "next";
    try {
      const next = await import("../src/server/edge-cache.ts");
      const nonce = crypto.randomUUID();
      const render = async () => page("next build")(nonce);
      const response = await next.withPublicCache(home(), render, cache, nonce);
      expect(await response.text()).toContain("next build");
      expect([...cache.values.keys()]).toEqual([
        `${origin}/?build=${BUILD_ID}`,
        `${origin}/?build=next`,
      ]);
    } finally {
      state.site.WEB_BUILD_ID = BUILD_ID;
      vi.resetModules();
    }
  });

  it("purges every cached path under the key it was stored with", async () => {
    const paths = allPublicPaths();
    const types = new Map([
      [pdf, "application/pdf"],
      ["/sitemap.xml", "application/xml"],
      ["/", "text/html"],
      ["/curriculum", "text/html"],
    ]);
    const serve = async (path: string, text: string) => {
      const nonce = crypto.randomUUID();
      const type = types.get(path) ?? "application/json";
      const render = async () =>
        type === "text/html"
          ? page(text)(nonce)
          : new Response(text, { headers: { "content-type": type } });
      const response = await withPublicCache(new Request(origin + path), render, cache, nonce);
      return response.text();
    };
    await Promise.all(paths.map((path) => serve(path, "before")));
    const stored = [...cache.values.keys()];
    expect(stored).toHaveLength(paths.length);
    expect(await serve("/", "after")).toContain("before");

    const purged: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const { files } = decodePurge(init?.body);
      for (const file of files) {
        purged.push(file);
        cache.values.delete(file);
      }
      return Response.json({ success: true });
    });
    const edit = new Request(`${origin}/admin/content/profile`);
    await purge(edit, paths);

    expect(purged.toSorted()).toEqual(stored.toSorted());
    const after = await Promise.all(paths.map((path) => serve(path, "after")));
    for (const text of after) {
      expect(text).toContain("after");
    }
  });

  it.each(["/api/cv-home", "/api/cv-website", "/sitemap.xml"])(
    "serves %s from the cache byte for byte",
    async (path) => {
      const first = await visit(new Request(origin + path), unreachable);
      const put = vi.spyOn(cache, "put");
      const second = await visit(new Request(origin + path), unreachable);
      expect(put).not.toHaveBeenCalled();
      expect([...cache.values.keys()]).toEqual([`${origin}${path}?build=${BUILD_ID}`]);
      expect(second.headers.get("content-security-policy")).toContain("script-src 'self';");
      expect(second.headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
      expect(await second.arrayBuffer()).toEqual(await first.arrayBuffer());
    },
  );

  it("shows a saved entry to the next visitor, once the API purged this build's keys", async () => {
    signIn(sqlite);
    const cookie = await ownerCookie();
    const read = async (path: string) =>
      (await visit(new Request(origin + path), unreachable)).text();
    const before = await read("/api/cv-website");
    await read("/api/cv-home");
    await visit(home(), page("before"));
    const foreign = `${origin}/api/cv-website?build=other`;
    cache.values.set(foreign, new Response("other build"));
    const stored = [...cache.values.keys()].filter((key) => key !== foreign);
    expect(stored).toHaveLength(3);

    const purged: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const { files } = decodePurge(init?.body);
      for (const file of files) {
        purged.push(file);
        cache.values.delete(file);
      }
      return Response.json({ success: true });
    });
    // As the server function of the admin's save does, with the owner's request.
    const write = new Request(`${origin}/some-page`, { headers: { cookie } });
    await visit(write, async () => {
      const { entries } = await callApi((api) => api.adminReads.content());
      const entry = entries.find((item) => before.includes(item.organization));
      if (entry === undefined) {
        throw new Error("No entry on the website.");
      }
      await callApi((api) =>
        api.adminWrites.saveEntry({
          params: { id: entry.id },
          query: { create: false },
          payload: { ...entry, organization: "Renamed GmbH" },
        }),
      );
      return new Response();
    });

    expect(purged).toEqual(expect.arrayContaining(stored));
    expect([...cache.values.keys()]).toEqual([foreign]);
    expect(before).not.toContain("Renamed GmbH");
    expect(await read("/api/cv-website")).toContain("Renamed GmbH");
  });

  it("serves the PDF from the cache byte for byte", async () => {
    const nonce = crypto.randomUUID();
    const bytes = new Uint8Array([37, 80, 68, 70, 0, 255, 254, 128]);
    const file = new Uint8Array([
      ...bytes,
      ...new TextEncoder().encode(`<script nonce="${nonce}">`),
    ]);
    const render = vi.fn(
      async () => new Response(file, { headers: { "content-type": "application/pdf" } }),
    );
    const request = new Request(origin + pdf);
    const read = async () =>
      new Uint8Array(await (await withPublicCache(request, render, cache, nonce)).arrayBuffer());
    expect(await read()).toEqual(file);
    expect(await read()).toEqual(file);
    expect(render).toHaveBeenCalledOnce();
  });
});
