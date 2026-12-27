import { execFile } from "node:child_process";
import { captureArtifact, expectNoDiagnostics } from "@solidjs/diagnostics";
import { hydrate } from "@solidjs/web";
import { Schema } from "effect";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { refreshQueries } from "../src/lib/query";
import { createPage } from "./fixtures/query-page";

// Generous: the machine may be busy.
vi.setConfig({ testTimeout: 60_000 });
const settled = { timeout: 20_000 };

const PagesSchema = Schema.fromJsonString(
  Schema.Array(Schema.Struct({ html: Schema.String, asked: Schema.Array(Schema.String) })),
);
let pages: typeof PagesSchema.Type;

function renderUsers(...users: readonly string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, ["tests/fixtures/render-queries.ts", ...users], (error, stdout) => {
      if (error === null) {
        resolve(stdout);
      } else {
        reject(new Error("The query fixture failed to render", { cause: error }));
      }
    });
  });
}

function page(index: number) {
  const found = pages[index];
  if (found === undefined) {
    throw new Error("Missing server page");
  }
  return found;
}

beforeAll(async () => {
  pages = Schema.decodeSync(PagesSchema)(await renderUsers("ada", "bob"));
}, 60_000);

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

/** Vitest's globals are copies: inline scripts run in, and write to, jsdom's own window. */
function scriptWindow(): object {
  const dom: unknown = Reflect.get(globalThis, "jsdom");
  const view: unknown = typeof dom === "object" && dom !== null ? Reflect.get(dom, "window") : null;
  if (typeof view !== "object" || view === null) {
    throw new Error("Missing jsdom window");
  }
  return view;
}

it("shares reads within a server request and never between two", () => {
  expect(page(0).asked.toSorted()).toEqual(["cvs", "one"]);
  expect(page(1).asked.toSorted()).toEqual(["cvs", "one"]);
  expect(page(0).html).toContain("cvs of ada");
  expect(page(0).html).not.toContain("bob");
  expect(page(1).html).toContain("cvs of bob");
  expect(page(1).html).not.toContain("ada");
});

it("adopts the server's answers, then follows refreshes", async () => {
  const container = document.createElement("div");
  document.body.replaceChildren(container);
  container.innerHTML = page(0).html;
  for (const inert of container.querySelectorAll("script")) {
    const script = document.createElement("script");
    script.textContent = inert.textContent;
    inert.replaceWith(script);
  }
  vi.stubGlobal("_$HY", Reflect.get(scriptWindow(), "_$HY"));

  const heading = container.querySelector("h1");
  const asked: string[] = [];
  let version = 1;
  const Page = createPage((name) => {
    asked.push(name);
    return Promise.resolve(Array.from({ length: version }, () => `${name} v${version}`));
  });
  const errors: unknown[] = [];

  const { artifact } = await captureArtifact(
    async () => {
      const dispose = hydrate(() => <Page />, container, {
        onError: (error) => {
          errors.push(error);
        },
      });
      try {
        await new Promise((resolve) => {
          setTimeout(resolve, 20);
        });
        // Only the page's own preload asked; no view repeated what the server answered.
        expect(asked).toEqual(["cvs"]);
        expect(container.querySelector("h1")).toBe(heading);
        expect(container.querySelector("p")?.textContent).toBe("one of ada");

        version = 2;
        await refreshQueries(["admin-cvs"]);
        await vi.waitFor(() => {
          expect(container.querySelector("h1")?.textContent).toBe("2");
        }, settled);
        expect(container.querySelectorAll("li")).toHaveLength(2);
        expect(container.querySelector("p")?.textContent).toBe("one of ada");
        expect(asked).toEqual(["cvs", "cvs"]);
      } finally {
        dispose();
      }
    },
    { scenario: "query-hydration", attribution: { hotTime: false } },
  );

  expect(errors).toEqual([]);
  expectNoDiagnostics(artifact);
});
