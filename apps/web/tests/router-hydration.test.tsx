import { execFile } from "node:child_process";
import { captureArtifact, expectNoDiagnostics } from "@solidjs/diagnostics";
import { hydrate } from "@solidjs/web";
import { Schema } from "effect";
import { flush, onHydrationEnd } from "solid-js";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { paths } from "../src/lib/paths";

vi.mock("../src/routeTree.gen", () => import("./fixtures/router-tree"));

const first = paths({ from: "first" });
const second = paths.curriculum({ from: "second" });
let pages: readonly [string, string];

/** Renders the paths in one Node process, since this one has the browser build of Solid. */
function renderRoutes(...urls: readonly string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, ["tests/fixtures/render-routes.ts", ...urls], (error, stdout) => {
      if (error === null) {
        resolve(stdout);
      } else {
        reject(new Error("The route fixture failed to render", { cause: error }));
      }
    });
  });
}

beforeAll(async () => {
  const stdout = await renderRoutes(first, second);
  pages = Schema.decodeSync(Schema.fromJsonString(Schema.Tuple([Schema.String, Schema.String])))(
    stdout,
  );
}, 60_000);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

/**
 * The window inline scripts run in. Vitest copies jsdom's window onto its own global and
 * points `document.defaultView` there, so a script's globals only exist on this one.
 */
function scriptWindow(): object {
  const dom: unknown = Reflect.get(globalThis, "jsdom");
  const view: unknown = typeof dom === "object" && dom !== null ? Reflect.get(dom, "window") : null;
  if (typeof view !== "object" || view === null) {
    throw new Error("Missing jsdom window");
  }
  return view;
}

const isRecord = Schema.is(Schema.Record(Schema.String, Schema.Unknown));

/**
 * Loads the route chunks the server listed for each boundary. hydrate() would import them by
 * URL, which only a browser can. They arrive when the returned function is called.
 */
function holdChunks(registry: unknown): () => void {
  const answers = isRecord(registry) ? registry["r"] : undefined;
  if (!isRecord(registry) || !isRecord(answers)) {
    throw new Error("Missing hydration registry");
  }
  const modules: Record<string, unknown> = {};
  const loading: Record<string, Promise<unknown>> = {};
  const { promise: arrival, resolve: arrive } = Promise.withResolvers<undefined>();
  for (const [name, chunks] of Object.entries(answers)) {
    if (name.endsWith("_assets") && isRecord(chunks)) {
      for (const key of Object.keys(chunks)) {
        loading[key] = Promise.all([import("./fixtures/router-pages"), arrival]).then(([page]) => {
          modules[key] = page;
          return page;
        });
      }
    }
  }
  expect(Object.keys(loading)).toHaveLength(1);
  Object.assign(registry, { modules, loading });
  return () => {
    arrive(undefined);
  };
}

/** Shows the server's markup and runs its inline scripts in order, as the HTML parser would. */
function loadPage(html: string) {
  const view = scriptWindow();
  Reflect.set(view, "scrollTo", vi.fn());
  vi.stubGlobal("scrollTo", vi.fn());

  const container = document.createElement("div");
  document.body.replaceChildren(container);
  container.innerHTML = html;
  // Scripts set through innerHTML never run; fresh copies do.
  for (const inert of container.querySelectorAll("script")) {
    const script = document.createElement("script");
    script.textContent = inert.textContent;
    inert.replaceWith(script);
  }

  // The registry generateHydrationScript() created, handed to the global hydrate() reads.
  const registry: unknown = Reflect.get(view, "_$HY");
  const arrive = holdChunks(registry);
  vi.stubGlobal("_$HY", registry);
  return { container, arrive };
}

function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) {
    throw new Error("Missing server control");
  }
  return value;
}

it("isolates concurrent requests by path and search", () => {
  expect(pages[0]).toContain(first);
  expect(pages[0]).not.toContain(second);
  expect(pages[1]).toContain(second);
  expect(pages[1]).not.toContain(first);
});

it("hydrates the original label and control without losing interactivity", async () => {
  history.replaceState(null, "", first);
  const { container, arrive } = loadPage(pages[0]);
  const button = present(container.querySelector("button"));
  const label = present(container.querySelector("label"));
  const { id } = button;
  expect(id).not.toBe("");
  expect(label.control).toBe(button);

  const warn = vi.spyOn(console, "warn");
  const error = vi.spyOn(console, "error");
  // As in the browser: the app's module loads once the server's markup is there.
  const { default: App } = await import("../src/App");
  const errors: unknown[] = [];
  const { artifact } = await captureArtifact(
    async () => {
      const dispose = hydrate(() => <App />, container, {
        onError: (cause) => {
          errors.push(cause);
        },
      });
      try {
        const hydrated = new Promise<void>((resolve) => {
          onHydrationEnd(resolve);
        });
        await Promise.resolve();
        arrive();
        await hydrated;
        expect(container.querySelector("button")).toBe(button);
        expect(container.querySelector("label")).toBe(label);
        expect(button.id).toBe(id);
        expect(label.control).toBe(button);
        button.click();
        flush();
        expect(button.textContent).toBe("1");

        present(container.querySelectorAll("button")[1]).click();
        await vi.waitFor(() => {
          expect(container.querySelector("article")?.textContent).toBe(paths.curriculum());
        });
        expect(container.querySelector("main")).toBeNull();

        history.back();
        await vi.waitFor(() => {
          expect(container.querySelector("label")?.textContent).toBe(first);
        });
        expect(container.querySelectorAll("main")).toHaveLength(1);
        expect(container.querySelector("article")).toBeNull();
        const returned = present(container.querySelector("button"));
        expect(present(container.querySelector("label")).control).toBe(returned);
        returned.click();
        flush();
        expect(returned.textContent).toBe("1");

        history.forward();
        await vi.waitFor(() => {
          expect(container.querySelector("article")?.textContent).toBe(paths.curriculum());
        });
        expect(container.querySelectorAll("article")).toHaveLength(1);
        expect(container.querySelector("main")).toBeNull();
      } finally {
        dispose();
      }
    },
    // hotTime is a wall-clock budget: it measures the machine, not the hydration.
    { scenario: "route-hydration", attribution: { hotTime: false } },
  );

  expect(errors).toEqual([]);
  expectNoDiagnostics(artifact);
  expect(warn).not.toHaveBeenCalled();
  expect(error).not.toHaveBeenCalled();
});
