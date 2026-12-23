import { afterEach, describe, expect, it, vi } from "vitest";
import { BUILD_ID } from "../src/build-id.ts";
import { purgePublicCache, withPublicCache } from "../src/server/edge-cache.ts";

const origin = "https://christophstach.dev";
const pdf = "/christoph-stach-cv.pdf";

describe("edge-cache", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("caches public PDFs with client revalidation and skips private or noncanonical requests", async () => {
    const values = new Map<string, Response>();
    const cache = {
      match: (key: Request) => Promise.resolve(values.get(key.url)?.clone()),
      put: (key: Request, response: Response) => {
        values.set(key.url, response);
        return Promise.resolve();
      },
    };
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

    await expect(
      purgePublicCache(request, [pdf], "zone", "secret", new AbortController().signal),
    ).rejects.toThrow(/purge failed/u);
  });
});
