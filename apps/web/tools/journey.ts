// The browser journey: a visitor and the owner on the built site, both Workers in local
// `workerd` with a database of their own. `pnpm test:journey`; README, "Tests".
// `--install-browser` downloads the Chrome that belongs to this puppeteer-core instead.
import assert from "node:assert/strict";
import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { type AddressInfo, createServer } from "node:net";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { Browser, computeExecutablePath, install } from "@puppeteer/browsers";
import { type HTTPResponse, type Page, launch } from "puppeteer-core";
import { PUPPETEER_REVISIONS } from "puppeteer-core/internal/revisions.js";
import { type Run, startRun } from "./journey-run.ts";

const INFRA = resolve(import.meta.dirname, "../../../infra");
const START_MS = 180_000;
const STEP_MS = 30_000;

const CHROME = {
  browser: Browser.CHROMEHEADLESSSHELL,
  buildId: PUPPETEER_REVISIONS["chrome-headless-shell"],
  cacheDir: join(homedir(), ".cache/puppeteer"),
};

/**
 * What the browser may complain about: the admin's page checks, which need the Chrome this
 * run's API doesn't have. The Solid warnings of the dev server ("Hydration completed with n
 * unclaimed server-rendered node(s)") aren't in the built site, so they aren't on the list.
 */
const ALLOWED: readonly RegExp[] = [
  /^Failed to load resource: .* status of 50[03] .*\/_server\/data\/check(?:CvPages|AdminLetterPages)-/u,
];

function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

// ── What it runs on ──────────────────────────────────────────────────────────

function chromePath(): string {
  const path = process.env["CHROME_PATH"] ?? computeExecutablePath(CHROME);

  if (!existsSync(path)) {
    throw new Error(
      `No Chrome at ${path}. Run "pnpm test:journey --install-browser", or set CHROME_PATH.`,
    );
  }

  return path;
}

/** A port nothing listens on. */
async function freePort(): Promise<number> {
  const server = createServer();
  const { promise, resolve: listening, reject } = Promise.withResolvers<AddressInfo>();

  server.once("error", reject);
  server.listen(0, "localhost", () => {
    const address = server.address();

    if (address === null || typeof address === "string") {
      reject(new Error("No port."));
    } else {
      listening(address);
    }
  });

  const { port } = await promise;
  const closed = Promise.withResolvers<undefined>();

  server.close(() => {
    closed.resolve(undefined);
  });
  await closed.promise;
  return port;
}

/** Starts one of infra's programs; `output` has what it wrote. */
function program(args: readonly string[], env: Readonly<Record<string, string>>) {
  const child = spawn(process.execPath, args, {
    cwd: INFRA,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const output: string[] = [];

  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding("utf8");
    stream.on("data", (text: string) => {
      output.push(text);
    });
  }

  return { child, output };
}

async function exitOf(child: ChildProcess): Promise<number | null> {
  const { promise, resolve: exited, reject } = Promise.withResolvers<number | null>();

  child.once("error", reject);
  child.once("exit", exited);
  return promise;
}

/** Builds the site as a deployment does. */
async function buildSite({ directory, env }: Run): Promise<void> {
  const { child, output } = program(["src/build-site.ts", join(directory, "site")], env);

  if ((await exitOf(child)) !== 0) {
    throw new Error(`The site didn't build:\n${output.join("")}`);
  }
}

/** Starts both Workers and the database; the site's origin, once it answers. */
async function startSite({ directory, env }: Run) {
  const port = await freePort();
  const origin = `http://localhost:${port}`;
  const settings = join(directory, "settings.env");

  // In place of a developer's own .env. None of them opens anything.
  await writeFile(
    settings,
    Object.entries({
      SESSION_SECRET: randomBytes(32).toString("hex"),
      CRON_SECRET: randomBytes(32).toString("hex"),
      GOOGLE_CLIENT_ID: "journey",
      GOOGLE_CLIENT_SECRET: "journey",
      ADMIN_GOOGLE_EMAIL: "owner@example.com",
    })
      .map(([name, value]) => `${name}=${value}`)
      .join("\n"),
  );

  const { child, output } = program(
    [
      "node_modules/alchemy/bin/cli.js",
      "dev",
      "--config",
      "src/alchemy.run.ts",
      "--stage",
      "journey",
      "--env-file",
      settings,
      "--no-input",
    ],
    {
      ...env,
      ALCHEMY_DIR: join(directory, "alchemy"),
      GITHUB_SHA: "journey",
      JOURNEY_PORT: String(port),
      JOURNEY_SITE: join(directory, "site"),
    },
  );
  const end = Date.now() + START_MS;

  /* oxlint-disable eslint/no-await-in-loop -- asks until the site answers. */
  while (!(await answers(origin))) {
    if (child.exitCode !== null || Date.now() > end) {
      throw new Error(`The site didn't start:\n${output.join("")}`);
    }

    await sleep(500);
  }
  /* oxlint-enable eslint/no-await-in-loop */

  return { origin, output };
}

/** Whether the site answers, asked for a page that needs neither the API nor the cache. */
async function answers(origin: string): Promise<boolean> {
  try {
    return (await fetch(`${origin}/legal-notice`, { signal: AbortSignal.timeout(10_000) })).ok;
  } catch {
    return false;
  }
}

// ── The browser ──────────────────────────────────────────────────────────────

const PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" />';

/** Opens a page that collects what goes wrong in it, and reaches no site but this one. */
async function openPage(run: Run, origin: string) {
  const browser = await launch({
    executablePath: chromePath(),
    args: ["--no-sandbox"],
    env: run.env,
    userDataDir: join(run.directory, "chrome"),
  });
  const page = await browser.newPage();
  const problems: string[] = [];
  const note = (problem: string) => {
    if (!ALLOWED.some((allowed) => allowed.test(problem))) {
      problems.push(`${new URL(page.url()).pathname}: ${problem}`);
    }
  };

  page.setDefaultTimeout(STEP_MS);
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warn") {
      note(`${message.text()} (${message.location().url ?? "inline"})`);
    }
  });
  page.on("pageerror", (error) => {
    note(String(error));
  });
  await page.evaluateOnNewDocument(() => {
    document.addEventListener("securitypolicyviolation", ({ violatedDirective, blockedURI }) => {
      globalThis.reportError(new Error(`CSP: ${violatedDirective} blocked ${blockedURI}`));
    });
  });
  await page.setRequestInterception(true);
  page.on("request", (request) => {
    const { hostname, origin: asked, protocol } = new URL(request.url());

    if (asked === origin || protocol === "data:") {
      void request.continue();
    } else if (hostname === "lh3.googleusercontent.com") {
      void request.respond({ contentType: "image/svg+xml", body: PICTURE });
    } else {
      note(`It asked ${asked}.`);
      void request.abort();
    }
  });

  return { browser, page, problems };
}

/** Opens a page and waits until it is quiet: hydrated, with nothing left to load. */
async function open(page: Page, address: string) {
  return page.goto(address, { waitUntil: "networkidle0" });
}

/**
 * Hydration keeps what the server rendered. Only elements the HTML parser made have the
 * server's `_hk`: those a page loses were rendered anew, with what was typed or focused in them.
 * Only the color scheme's icon may change: the server doesn't read the visitor's choice.
 */
async function keepsServerElements(page: Page, response: HTTPResponse | null): Promise<void> {
  assert.ok(response !== null, "the page has a response");
  const [served, lost] = await page.evaluate(
    (html, icon) => {
      const keys = (root: Document) =>
        [...root.querySelectorAll("[_hk]")]
          .filter((element) => !element.matches(icon))
          .map((element) => element.getAttribute("_hk"));
      const kept = new Set(keys(document));
      const all = keys(new DOMParser().parseFromString(html, "text/html"));

      return [all.length, all.filter((key) => !kept.has(key))] as const;
    },
    await response.text(),
    `${COLOR_SCHEME} *`,
  );

  assert.ok(served > 20, "the server rendered the page");
  assert.deepEqual(lost, [], `${pathOf(page)} keeps the server's elements`);
}

/** The current link's own look, next to another link's of the same list. */
async function currentLink(page: Page, list: string) {
  return page.$eval(list, (nav) => {
    const current = nav.querySelector('a[aria-current="page"]');
    const other = nav.querySelector("a:not([aria-current])");

    if (current === null || other === null) {
      throw new Error("The list has no current link, or no other.");
    }

    return {
      text: current.textContent.trim(),
      marked: getComputedStyle(current).color !== getComputedStyle(other).color,
    };
  });
}

function pathOf(page: Page): string {
  return new URL(page.url()).pathname;
}

async function waitForPath(page: Page, path: string): Promise<void> {
  await page.waitForFunction((expected) => location.pathname === expected, {}, path);
}

// ── The journey ──────────────────────────────────────────────────────────────

const PRIMARY_NAV = "#primary-nav";
const ADMIN_NAV = 'nav[aria-label="Admin sections"]';
const COLOR_SCHEME = 'button[aria-label^="Color scheme"]';
const SAVE = "button[type=submit]";
const NOTE = "textarea";
const PHONE = "input[type=tel]";

/** A page out of the edge cache: the nonce of its policy, which every script of it needs. */
async function cachedNonce(address: string): Promise<string> {
  const response = await fetch(address);
  const html = await response.text();
  const nonce = /'nonce-([^']+)'/u.exec(response.headers.get("content-security-policy") ?? "")?.[1];
  const scripts = [...html.matchAll(/<script\b[^>]*>/gu)].map(([tag]) => tag);

  assert.equal(response.headers.get("cf-cache-status"), "HIT", "the page is from the cache");
  assert.ok(nonce !== undefined && scripts.length > 0, "the page has a nonce and scripts");
  assert.deepEqual(
    scripts.filter((tag) => !tag.includes(`nonce="${nonce}"`)),
    [],
    "every script has the policy's nonce",
  );
  return nonce;
}

function steps(page: Page, origin: string): [name: string, step: () => Promise<void>][] {
  const text = `Saved by the journey ${randomBytes(4).toString("hex")}`;

  return [
    [
      "a public page hydrates",
      async () => {
        await keepsServerElements(page, await open(page, origin));
        assert.deepEqual(await currentLink(page, PRIMARY_NAV), {
          text: "Home",
          marked: true,
        });
        await page.click(COLOR_SCHEME);
        await page.waitForSelector('button[aria-label^="Color scheme: light"]');
      },
    ],
    [
      "a link goes on without a reload",
      async () => {
        await page.evaluate(() => {
          Reflect.set(globalThis, "stayed", true);
        });
        await page.click(`${PRIMARY_NAV} a[href="/curriculum"]`);
        await waitForPath(page, "/curriculum");
        await page.waitForSelector(`${PRIMARY_NAV} a[href="/curriculum"][aria-current="page"]`);
        assert.equal((await currentLink(page, PRIMARY_NAV)).marked, true);
        assert.ok(await page.evaluate(() => Reflect.has(globalThis, "stayed")));
      },
    ],
    [
      "a cached page has a new nonce each time, and hydrates",
      async () => {
        await (await fetch(`${origin}/curriculum`)).text();
        const nonces = [
          await cachedNonce(`${origin}/curriculum`),
          await cachedNonce(`${origin}/curriculum`),
        ];
        assert.notEqual(nonces[0], nonces[1]);

        const response = await open(page, `${origin}/curriculum`);
        assert.equal(response?.headers()["cf-cache-status"], "HIT");
        await keepsServerElements(page, response);
        await page.click(COLOR_SCHEME);
        await page.waitForSelector('button[aria-label^="Color scheme: dark"]');
      },
    ],
    [
      "a stranger is sent to the login page",
      async () => {
        await open(page, `${origin}/admin/content/projects`);
        assert.equal(pathOf(page), "/login");
      },
    ],
    [
      "the owner signs in",
      async () => {
        await open(page, `${origin}/auth/dev`);
        assert.equal(pathOf(page), "/admin");
        assert.deepEqual(await currentLink(page, ADMIN_NAV), {
          text: "Overview",
          marked: true,
        });
      },
    ],
    [
      "what is typed right after a client navigation stays",
      async () => {
        await open(page, `${origin}/admin/content/projects`);
        await page.click(`${ADMIN_NAV} a[href="/admin/content/profile"]`);
        await page.waitForSelector(PHONE);
        await page.focus(PHONE);
        await page.keyboard.type(" 0815");
        await page.waitForNetworkIdle();
        assert.match(await page.$eval(PHONE, (field) => field.value), / 0815$/u);
        await page.locator("button::-p-text(Discard)").click();
        await page.waitForSelector(SAVE, { hidden: true });
      },
    ],
    [
      "an edited record is saved and still there after a reload",
      async () => {
        await open(page, `${origin}/admin/content/projects`);
        await page.click('main a[href^="/admin/content/projects/"]');
        await page.waitForSelector(NOTE);
        // At once, without waiting for the network: the list's links load the editor as a new
        // page, so this is typed into the server's field before the page is hydrated.
        await page.focus(NOTE);
        await page.keyboard.type(text);
        await page.waitForNetworkIdle();
        assert.equal(await page.$eval(NOTE, (field) => field.value), text);
        await page.locator(SAVE).click();
        // The bar goes once what is stored is what was typed.
        await page.waitForSelector(SAVE, { hidden: true });
        const response = await page.reload({ waitUntil: "networkidle0" });
        await keepsServerElements(page, response);
        assert.equal(await page.$eval(NOTE, (field) => field.value), text);
      },
    ],
    [
      "signing out ends the session",
      async () => {
        await page.locator("aside button ::-p-text(Sign out)").click();
        await waitForPath(page, "/");
        await open(page, `${origin}/admin`);
        assert.equal(pathOf(page), "/login");
        const cookies = await page.browserContext().cookies();
        assert.deepEqual(
          cookies.map(({ name }) => name).filter((name) => name.includes("session")),
          [],
        );
      },
    ],
  ];
}

async function journey(run: Run): Promise<void> {
  const started = Date.now();
  const seconds = () => `${((Date.now() - started) / 1000).toFixed(1)} s`;
  await buildSite(run);
  say(`built    ${seconds()}`);
  const { origin, output } = await startSite(run);
  say(`started  ${seconds()}`);
  const { browser, page, problems } = await openPage(run, origin);

  for (const [name, step] of steps(page, origin)) {
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one visitor, one step after the other.
      await step();
      assert.deepEqual(problems, [], "the browser has nothing to complain about");
    } catch (error) {
      const unusual = output
        .join("")
        .split("\n")
        .filter((line) => !line.includes('"outcome":"ok"'));

      say(`FAIL     ${name}, at ${page.url()}`);
      say(`\nThe browser's complaints:\n${problems.join("\n")}`);
      say(`\nThe Workers' last lines:\n${unusual.slice(-12).join("\n")}\n`);
      throw error;
    }
    say(`ok       ${name}`);
  }

  await browser.close();
  say(`done     ${seconds()}`);
}

if (process.argv.includes("--install-browser")) {
  say((await install(CHROME)).executablePath);
} else {
  chromePath();
  const run = startRun();

  // The run's watcher cleans up once this process is gone.
  for (const [name, code] of [
    ["SIGINT", 130],
    ["SIGTERM", 143],
    ["SIGHUP", 129],
  ] as const) {
    process.once(name, () => {
      process.exit(code);
    });
  }

  try {
    await journey(run);
  } finally {
    await run.end();
  }
}
