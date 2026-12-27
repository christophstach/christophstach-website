import { DEFAULT_CV_LAYOUT } from "@christophstach/contracts/data/cv-print-layout";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { asAnyone, asOwner, signIn } from "./fixtures/admin-client.ts";
import { LocalD1, migratedDatabase } from "./fixtures/local-d1.ts";

// Printing over the real contract, with a stand-in for Browser Run that notes
// what Chrome is asked to open, and as whom.

interface Chrome {
  bindings: { DB?: unknown; BROWSER?: unknown };
  opened: { url: string; cookies: Record<string, string> }[];
  /** Where a page ends up, and with which status. */
  answer: (url: string) => { url: string; status: number };
  pdf: Uint8Array;
  onPrint: () => void;
  running: number;
}

const chrome = vi.hoisted((): Chrome => ({
  bindings: {},
  opened: [],
  answer: (url) => ({ url, status: 200 }),
  pdf: new Uint8Array(),
  onPrint: () => {},
  running: 0,
}));
vi.mock("../src/bindings.ts", () => ({ getBindings: async () => chrome.bindings }));
vi.mock("../src/env.ts", async () => ({ env: (await import("./fixtures/env.ts")).testEnv }));
vi.mock("@cloudflare/puppeteer", () => ({
  launch: async () => {
    chrome.running += 1;
    const cookies: Record<string, string> = {};

    return {
      setCookie: async (...given: { name: string; value: string; domain: string }[]) => {
        for (const { name, value, domain } of given) {
          expect(domain).toBe("christophstach.dev");
          cookies[name] = value;
        }
      },
      newPage: async () => ({
        goto: async (url: string) => {
          chrome.opened.push({ url, cookies });
          const { url: end, status } = chrome.answer(url);
          return { ok: () => status === 200, status: () => status, url: () => end };
        },
        evaluate: async () => {},
        pdf: async () => {
          chrome.onPrint();
          return chrome.pdf;
        },
        close: async () => {},
      }),
      close: async () => {
        chrome.running -= 1;
      },
    };
  },
}));

const ORIGIN = "https://christophstach.dev";
const SESSION = "__Secure-better-auth.session_token";

/** The owner's own cookie, signature and all. */
const SIGNED: unknown = expect.stringMatching(/^a{64}\./u);
/** What two pages with text at half height and near the top fill, as stored and as listed. */
const FILLS: unknown = expect.stringMatching(/^\[0\.5,0\.1\d*\]$/u);
const MEASURED: unknown = expect.arrayContaining([
  expect.objectContaining({ id: "frontend", pageFills: [0.5, expect.closeTo(0.1, 0)] }),
]);

/** An A4 PDF whose pages each have one line of text, at these heights in points. */
function pdfWith(...heights: number[]): Uint8Array {
  const pages = heights.map((_height, index) => 4 + index * 2);
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((id) => `${id} 0 R`).join(" ")}]>>`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
    ...heights.flatMap((height, index) => {
      const text = `BT /F1 10 Tf 60 ${height} Td (Text) Tj ET`;

      return [
        `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + index * 2} 0 R>>`,
        `<</Length ${text.length}>>stream\n${text}\nendstream`,
      ];
    }),
  ];
  let file = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = file.length;
    file += `${index + 1} 0 obj${object}endobj\n`;
    return offset;
  });
  const table = offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");

  return new TextEncoder().encode(
    `${file}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${table}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${file.length}\n%%EOF`,
  );
}

let sqlite = migratedDatabase();

beforeEach(() => {
  sqlite = migratedDatabase();
  chrome.bindings = { DB: new LocalD1(sqlite), BROWSER: {} };
  chrome.opened = [];
  chrome.answer = (url) => ({ url, status: 200 });
  chrome.onPrint = () => {};
  chrome.pdf = pdfWith(421, 700);
  signIn(sqlite);
  vi.stubGlobal("fetch", async () => {
    throw new Error("Unexpected fetch.");
  });
});

afterEach(() => {
  expect(chrome.running).toBe(0);
  vi.unstubAllGlobals();
  sqlite.close();
});

function stored(id: string): unknown {
  return sqlite
    .prepare("select page_fills as fills, page_fills_build as build from cvs where id=?")
    .get(id);
}

function check(id: string, trial?: Record<string, string>) {
  return asOwner("POST", `/api/admin/cvs/${id}/page-check`, trial === undefined ? {} : { trial });
}

describe("the public PDF", () => {
  it("prints the public page as nobody, in light mode", async () => {
    const response = await asAnyone("GET", "/christoph-stach-cv.pdf", undefined, {
      cookie: `${SESSION}=someone; color-mode=dark; other=1`,
    });

    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      'inline; filename="christoph-stach-cv.pdf"',
    );
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(chrome.pdf);
    expect(chrome.opened).toEqual([
      { url: `${ORIGIN}/cv-print`, cookies: { "color-mode": "light" } },
    ]);
  });

  it("is no login or error page, and not to be cached when it fails", async () => {
    chrome.answer = () => ({ url: `${ORIGIN}/login`, status: 200 });
    const moved = await asAnyone("GET", "/christoph-stach-cv.pdf");
    chrome.answer = (url) => ({ url, status: 500 });
    const failed = await asAnyone("GET", "/christoph-stach-cv.pdf");

    for (const response of [moved, failed]) {
      expect(response.status).toBe(500);
      expect(response.headers.get("content-type")).toContain("text/plain");
    }
  });

  it("is unavailable, not broken, without a browser", async () => {
    delete chrome.bindings.BROWSER;
    const response = await asAnyone("GET", "/christoph-stach-cv.pdf");

    expect(response.status).toBe(503);
    expect(await response.text()).toBe(
      "PDF rendering is temporarily unavailable. Please try again later.",
    );
  });
});

describe("a private PDF", () => {
  it("is printed with the owner's session alone, and kept out of caches", async () => {
    const response = await asOwner("GET", "/api/admin/cv/frontend");

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("content-disposition")).toBe(
      'inline; filename="christoph-stach-cv-frontend.pdf"',
    );
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(chrome.pdf);
    expect(chrome.opened).toEqual([
      {
        url: `${ORIGIN}/admin/cv-print/frontend`,
        cookies: { "color-mode": "light", [SESSION]: SIGNED },
      },
    ]);
  });

  it("starts no browser for a stranger or for a CV that isn't there", async () => {
    const stranger = await asAnyone("GET", "/api/admin/cv/frontend");
    const missing = await asOwner("GET", "/api/admin/cv/nowhere");

    expect(stranger.status).toBe(401);
    expect(await stranger.text()).toBe("Sign in to use the admin.");
    expect(missing.status).toBe(404);
    expect(await missing.text()).toBe('No CV "nowhere".');
    expect(chrome.opened).toEqual([]);
  });
});

describe("a page check", () => {
  it("measures each page and stores the result under the site's build", async () => {
    const response = await check("frontend");
    const answer = await response.json();

    expect(answer).toMatchObject({ trial: false, pages: [{}, {}] });
    expect(chrome.opened.map(({ url }) => url)).toEqual([`${ORIGIN}/admin/cv-print/frontend`]);
    expect(stored("frontend")).toEqual({
      fills: FILLS,
      build: "web-build",
    });
    expect(await (await asOwner("GET", "/api/admin/cvs")).json()).toMatchObject({
      cvs: MEASURED,
    });
  });

  it("prints the primary CV like the public does", async () => {
    await check("general");

    expect(chrome.opened).toEqual([
      { url: `${ORIGIN}/cv-print`, cookies: { "color-mode": "light" } },
    ]);
    expect(stored("general")).toMatchObject({ build: "web-build" });
  });

  it("shows trial steps without storing them, and takes the stored ones for no trial", async () => {
    const before = stored("frontend");
    const trial = await check("frontend", { ...DEFAULT_CV_LAYOUT, spacing: "compact" });

    expect(await trial.json()).toMatchObject({ trial: true });
    expect(new URL(chrome.opened[0]?.url ?? "").searchParams.get("spacing")).toBe("compact");
    expect(stored("frontend")).toEqual(before);

    expect(await (await check("frontend", DEFAULT_CV_LAYOUT)).json()).toMatchObject({
      trial: false,
    });
    expect(stored("frontend")).not.toEqual(before);
  });

  it("isn't stored when the CV changed while Chrome printed", async () => {
    const before = stored("frontend");
    chrome.onPrint = () => {
      sqlite.exec("update cvs set role='Other', updated_at=updated_at+1 where id='frontend'");
    };

    expect((await check("frontend")).status).toBe(200);
    expect(stored("frontend")).toEqual(before);
  });

  it("says so when the print fails or the CV isn't there", async () => {
    chrome.answer = (url) => ({ url, status: 500 });
    const before = stored("frontend");

    expect((await check("frontend")).status).toBe(500);
    expect(stored("frontend")).toEqual(before);
    expect((await check("nowhere")).status).toBe(404);
  });
});
