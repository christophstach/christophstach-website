import assert from "node:assert/strict";
import { test } from "node:test";
import { purgePublicCache, withPublicCache } from "../src/server/edge-cache.ts";

const origin = "https://christophstach.dev";
const pdf = "/christoph-stach-cv.pdf";

await test("Caches public PDFs with client revalidation and skips private or noncanonical requests", async () => {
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
  assert.match(first.headers.get("cache-control") ?? "", /must-revalidate/u);
  assert.equal(await (await withPublicCache(request, render, cache)).text(), "1");
  await Promise.all(
    [
      new Request(origin + "/api/admin/cv/test"),
      new Request(origin + pdf + "?variant=1"),
      new Request(origin + pdf, { method: "POST" }),
      new Request(origin + pdf, { headers: { cookie: "color-mode=dark; admin-session=secret" } }),
      new Request(origin + pdf, { headers: { authorization: "Bearer token" } }),
    ].map(async (skip) => {
      assert.notEqual(await (await withPublicCache(skip, render, cache)).text(), "1");
    }),
  );
  assert.equal(values.size, 1);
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
  assert.equal(values.size, 0);
});

await test("Purge globally targets the current hostname and fails on a rejected purge", async (t) => {
  const request = new Request("https://staging.christophstach.dev/admin");
  t.mock.method(globalThis, "fetch", (url: string, init: RequestInit) => {
    assert.equal(url, "https://api.cloudflare.com/client/v4/zones/zone/purge_cache");
    assert.equal(
      init.body,
      JSON.stringify({ files: ["https://staging.christophstach.dev" + pdf] }),
    );
    return Promise.resolve(Response.json({ success: false }));
  });
  await assert.rejects(
    purgePublicCache(request, [pdf], "zone", "secret", new AbortController().signal),
    /purge failed/u,
  );
});
