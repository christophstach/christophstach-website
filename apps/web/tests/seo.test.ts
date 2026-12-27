import { readFileSync } from "node:fs";
import apiWorker from "@christophstach/api/worker";
import { Schema } from "effect";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SITE_URL } from "../src/lib/site";
import { handleRobotsTxt } from "../src/server/api/robots";
import { renderMeta, renderRoute } from "./fixtures/document-ssr";
import { readGraph } from "./fixtures/json-ld";

const worker = vi.hoisted(() => ({
  APP_STAGE: "production",
  WEB_BUILD_ID: "build",
  API: { fetch: async () => new Response(null, { status: 404 }) },
}));

vi.mock("/@id/cloudflare:workers", () => ({ env: worker }));
vi.mock("@christophstach/api/bindings", () => ({ getBindings: async () => ({}) }));
vi.mock("@christophstach/api/env", () => ({ env: { WEB_BUILD_ID: "build" } }));
const context = { waitUntil: () => {} };

afterEach(() => {
  worker.APP_STAGE = "production";
});

const NONCE = "test-nonce";
const HOME = `${SITE_URL}/`;
const INDEXABLE = [
  { path: "/", canonical: HOME, locale: "en_US", language: "en-US", type: "ProfilePage" },
  {
    path: "/curriculum",
    canonical: `${SITE_URL}/curriculum`,
    locale: "en_US",
    language: "en-US",
    type: "ProfilePage",
  },
  {
    path: "/privacy-policy",
    canonical: `${SITE_URL}/privacy-policy`,
    locale: "en_US",
    language: "en-US",
    type: "WebPage",
  },
] as const;

const parse = (html: string) => new JSDOM(html).window.document;
const graphs = (document: Document) =>
  document.querySelectorAll('script[type="application/ld+json"]');

/** The content of the page's one meta tag with this name or property. */
function meta(document: Document, name: string): string | null | undefined {
  const tags = document.querySelectorAll(`meta[name="${name}"], meta[property="${name}"]`);
  expect(tags.length, name).toBeLessThanOrEqual(1);
  return tags[0]?.getAttribute("content");
}

function pngSize(file: string) {
  const png = readFileSync(`public${file}`);
  expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

describe("public page metadata", () => {
  it.each(INDEXABLE)("links $path to the site and its owner", async (route) => {
    const document = parse(await renderRoute(route.path, NONCE));
    expect(graphs(document)).toHaveLength(1);
    const { site, person, page } = readGraph(graphs(document)[0]?.textContent);

    expect(site).toMatchObject({ "@id": `${HOME}#website`, url: HOME });
    expect(person).toMatchObject({ "@id": `${HOME}#person`, url: HOME });
    expect(site.publisher["@id"]).toBe(person["@id"]);

    expect(page).toMatchObject({
      "@type": route.type,
      "@id": `${route.canonical}#webpage`,
      url: route.canonical,
      inLanguage: route.language,
      isPartOf: { "@id": site["@id"] },
      name: document.title,
      description: meta(document, "description"),
    });
    expect(page.mainEntity?.["@id"]).toBe(route.type === "ProfilePage" ? person["@id"] : undefined);

    const canonicals = document.querySelectorAll('link[rel="canonical"]');
    expect([...canonicals].map((link) => link.getAttribute("href"))).toEqual([route.canonical]);
    expect(meta(document, "og:url")).toBe(route.canonical);
    expect(meta(document, "og:locale")).toBe(route.locale);
    expect(meta(document, "robots")).toBeUndefined();

    // The language declared around the heading, or for the document where these tests render none.
    const content = document.querySelector("h1") ?? document.documentElement;
    expect(content.closest("[lang]")?.getAttribute("lang")).toBe(route.language.slice(0, 2));
  });

  it.each(INDEXABLE)("gives $path a large-image preview, icons and a manifest", async (route) => {
    const document = parse(await renderRoute(route.path, NONCE));
    const image = `${SITE_URL}/images/og.png`;
    expect(meta(document, "twitter:card")).toBe("summary_large_image");
    expect(meta(document, "og:image")).toBe(image);
    expect(meta(document, "twitter:image")).toBe(image);
    expect(meta(document, "og:image:width")).toBe("1200");
    expect(meta(document, "og:image:height")).toBe("630");
    expect(meta(document, "og:image:type")).toBe("image/png");

    for (const link of document.querySelectorAll('link[rel*="icon"], link[rel="manifest"]')) {
      expect(readFileSync(`public${link.getAttribute("href") ?? ""}`).length).toBeGreaterThan(0);
    }
    expect(document.querySelectorAll('link[rel*="icon"]')).toHaveLength(3);
    expect(document.querySelectorAll('link[rel="manifest"]')).toHaveLength(1);
  });

  it.each(["/login", "/legal-notice", "/no-such-page"])(
    "keeps %s out of the index without a graph",
    async (path) => {
      const document = parse(await renderRoute(path, NONCE));
      expect(meta(document, "robots")).toMatch(/^noindex/u);
      expect(graphs(document)).toHaveLength(0);
      expect(document.querySelector('link[rel="canonical"], meta[property^="og:"]')).toBeNull();
    },
  );

  it("keeps markup in the data from closing the script", async () => {
    const attack = '</script><script id="injected">alert(1)</script><!--&amp;';
    const html = await renderMeta(
      { path: "/", title: attack, description: attack, person: { jobTitle: attack } },
      NONCE,
    );
    const document = parse(html);
    const [script] = graphs(document);
    const { page, person } = readGraph(script?.textContent);

    expect(person.jobTitle).toBe(attack);
    expect(page.description).toBe(attack);
    expect(script?.textContent).not.toMatch(/[<>&]/u);
    expect(document.querySelector("#injected")).toBeNull();
    expect(graphs(document)).toHaveLength(1);
  });

  it("gives the graph and the theme script the request's nonce", async () => {
    const document = parse(await renderRoute("/privacy-policy", NONCE));
    expect(graphs(document)[0]?.getAttribute("nonce")).toBe(NONCE);
    // The theme script has to stay first in the head and inline, ahead of the first paint.
    const theme = document.head.firstElementChild;
    expect(theme?.localName).toBe("script");
    expect(theme?.getAttribute("nonce")).toBe(NONCE);
    expect(theme?.textContent).toContain("color-mode");
  });
});

const robotsRequest = (host: string) => new Request(`https://${host}/robots.txt`);

describe("crawler files", () => {
  it("allows crawling in production and names the sitemap", async () => {
    const text = await handleRobotsTxt(robotsRequest("christophstach.dev")).text();
    expect(text).toContain("Allow: /\n");
    expect(text).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
    expect(text).not.toMatch(/^Disallow: \/$/mu);
  });

  it("disallows everything on staging", async () => {
    worker.APP_STAGE = "staging";
    const text = await handleRobotsTxt(robotsRequest("staging.christophstach.dev")).text();
    expect(text).toBe("User-agent: *\nDisallow: /\n");
  });

  it("lists only canonical URLs of indexable pages in the sitemap", async () => {
    const response = await apiWorker.fetch(new Request(`${SITE_URL}/sitemap.xml`), {}, context);
    const sitemap = new JSDOM(await response.text(), {
      contentType: "application/xml",
    }).window.document;
    const urls = [...sitemap.querySelectorAll("url > loc")].map((loc) => loc.textContent);
    expect(urls).toContain(HOME);
    expect(urls).toContain(`${SITE_URL}/curriculum`);
    const indexable = new Set<string>(INDEXABLE.map((route) => route.canonical));
    expect(urls.filter((url) => !indexable.has(url))).toEqual([]);
  });

  it("ships the images the metadata describes", () => {
    expect(pngSize("/images/og.png")).toEqual({ width: 1200, height: 630 });
    expect(pngSize("/apple-touch-icon.png")).toEqual({ width: 180, height: 180 });
  });

  it("lists existing icons in the manifest", () => {
    const manifest = Schema.decodeSync(
      Schema.fromJsonString(
        Schema.Struct({
          name: Schema.String,
          start_url: Schema.Literal("/"),
          icons: Schema.Array(Schema.Struct({ src: Schema.String })),
        }),
      ),
    )(readFileSync("public/manifest.webmanifest", "utf8"));
    expect(manifest.icons.length).toBeGreaterThan(0);
    for (const icon of manifest.icons) {
      expect(readFileSync(`public${icon.src}`).length).toBeGreaterThan(0);
    }
  });
});
