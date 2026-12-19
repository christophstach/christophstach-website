import "server-only";
import { Effect } from "effect";
import { COLOR_MODE_COOKIE } from "../lib/color-mode";
import { readCookie } from "../lib/cookies";
import { getBindings } from "./bindings";
import { purgePublicCache } from "./edge-cache";
import { env } from "./env";
import {
  ExternalFetchError,
  PdfRenderError,
  ServiceUnavailableError,
  runServerEffect,
} from "./effect";

interface PdfPage {
  goto(url: string): Promise<{ ok(): boolean; status(): number; url(): string } | null>;
  waitForFonts(): Promise<unknown>;
  pdf(): Promise<Uint8Array>;
  close(): Promise<void>;
}

interface PdfBrowser {
  setCookie(...cookies: { name: string; value: string; domain: string }[]): Promise<void>;
  newPage(): Promise<PdfPage>;
  close(): Promise<void>;
}

async function launchBrowser(): Promise<PdfBrowser> {
  if (import.meta.env.DEV) {
    const { launch } = await import("puppeteer-core");
    const browser = await launch({
      executablePath: env.CV_PDF_CHROME_PATH ?? "/usr/bin/google-chrome",
      headless: true,
      args: ["--no-sandbox"],
    });
    return {
      setCookie: (...cookies) => browser.setCookie(...cookies),
      newPage: async () => {
        const page = await browser.newPage();
        return {
          goto: (url) => page.goto(url, { waitUntil: "networkidle0" }),
          waitForFonts: () => page.evaluate("document.fonts.ready"),
          pdf: () => page.pdf({ preferCSSPageSize: true, printBackground: true }),
          close: () => page.close(),
        };
      },
      close: () => browser.close(),
    };
  }

  const { launch } = await import("@cloudflare/puppeteer");
  const { BROWSER } = await getBindings();
  if (!BROWSER) {
    throw new Error("Missing Browser Run binding.");
  }
  const browser = await launch(BROWSER);
  return {
    setCookie: (...cookies) => browser.setCookie(...cookies),
    newPage: async () => {
      const page = await browser.newPage();
      return {
        goto: (url) => page.goto(url, { waitUntil: "networkidle0" }),
        waitForFonts: () => page.evaluate("document.fonts.ready"),
        pdf: () => page.pdf({ preferCSSPageSize: true, printBackground: true }),
        close: () => page.close(),
      };
    },
    close: () => browser.close(),
  };
}

interface RenderJob {
  url: string;
  /** Cookies to send with the page request, e.g. the admin session for a private CV. */
  cookies: Map<string, string>;
}

function renderEffect({
  url,
  cookies,
}: RenderJob): Effect.Effect<Uint8Array, PdfRenderError | ServiceUnavailableError> {
  return Effect.scoped(
    Effect.gen(function* () {
      const browser = yield* Effect.acquireRelease(
        Effect.tryPromise({
          try: launchBrowser,
          catch: (cause) =>
            new ServiceUnavailableError({
              message: "PDF rendering is temporarily unavailable. Please try again later.",
              cause,
            }),
        }),
        (instance) =>
          Effect.tryPromise({
            try: () => instance.close(),
            catch: (cause) =>
              new PdfRenderError({
                message: "Failed to close headless browser after PDF rendering.",
                cause,
              }),
          }).pipe(Effect.ignore({ log: "Warn" })),
      );

      const page = yield* Effect.acquireRelease(
        Effect.tryPromise({
          try: async () => browser.newPage(),
          catch: (cause) =>
            new PdfRenderError({
              message: "Failed to open browser page for PDF rendering.",
              cause,
            }),
        }),
        (tab) =>
          Effect.tryPromise({
            try: () => tab.close(),
            catch: (cause) =>
              new PdfRenderError({
                message: "Failed to close browser page after PDF rendering.",
                cause,
              }),
          }).pipe(Effect.ignore({ log: "Warn" })),
      );

      // Cookies are scoped to the page's host, which is all Chrome requests here.
      const { hostname } = new URL(url);

      yield* Effect.tryPromise({
        try: () =>
          browser.setCookie(
            ...[...cookies].map(([name, value]) => ({ name, value, domain: hostname })),
          ),
        catch: (cause) =>
          new PdfRenderError({
            message: "Failed to configure browser cookies for PDF rendering.",
            cause,
          }),
      });

      const response = yield* Effect.tryPromise({
        try: async () => page.goto(url),
        catch: (cause) =>
          new PdfRenderError({
            message: "Failed to load print page for PDF rendering.",
            cause,
          }),
      });

      // Never cache login or error pages as a PDF.
      if (response === null || !response.ok() || response.url() !== url) {
        return yield* new PdfRenderError({
          message: `${url} answered ${response?.status() ?? "nothing"}.`,
        });
      }

      yield* Effect.tryPromise({
        try: () => page.waitForFonts(),
        catch: (cause) =>
          new PdfRenderError({
            message: "Failed while waiting for fonts before PDF rendering.",
            cause,
          }),
      });

      // Paper size and margins come from the page's own @page rule.
      return yield* Effect.tryPromise({
        try: () => page.pdf(),
        catch: (cause) =>
          new PdfRenderError({
            message: "Failed to print page to PDF.",
            cause,
          }),
      });
    }),
  );
}

/**
 * Prints a page of this site to PDF as an Effect. Pass `withSession` for pages
 * under /admin, so Chrome gets past the admin guard with the requester's session.
 */
export function renderPdfEffect(
  request: Request,
  path: string,
  withSession = false,
): Effect.Effect<Uint8Array, PdfRenderError | ServiceUnavailableError> {
  const cookies = new Map([[COLOR_MODE_COOKIE, "light"]]);
  if (withSession) {
    const cookieHeader = request.headers.get("cookie");
    for (const cookieName of ["__Secure-better-auth.session_token", "better-auth.session_token"]) {
      const session = readCookie(cookieHeader, cookieName);
      if (session !== undefined && session !== "") {
        cookies.set(cookieName, session);
      }
    }
  }

  // Private renders never share session cookies or browser state between jobs.
  return renderEffect({ url: new URL(path, request.url).href, cookies });
}

/**
 * Prints a page of this site to PDF. Pass `withSession` for pages under /admin,
 * so Chrome gets past the admin guard with the requester's session.
 */
export function renderPdf(
  request: Request,
  path: string,
  withSession = false,
): Promise<Uint8Array> {
  return runServerEffect(renderPdfEffect(request, path, withSession));
}

/** Purge across all PoPs. Cache.delete would evict only in the current data centre. */
export function revalidatePathsEffect(
  request: Request,
  paths: ReadonlyArray<string>,
): Effect.Effect<void, ExternalFetchError> {
  const { CACHE_PURGE_TOKEN: token, CLOUDFLARE_ZONE_ID: zone } = env;
  if (paths.length === 0 || import.meta.env.DEV) {
    return Effect.void;
  }
  if (zone === undefined || zone === "" || token === undefined || token === "") {
    return Effect.fail(new ExternalFetchError({ message: "Missing cache purge configuration." }));
  }
  return Effect.tryPromise({
    try: (signal) => purgePublicCache(request, paths, zone, token, signal),
    catch: (cause) => new ExternalFetchError({ message: "Could not purge public cache.", cause }),
  }).pipe(
    Effect.timeoutOrElse({
      duration: "10 seconds",
      orElse: () => Effect.fail(new ExternalFetchError({ message: "Cache purge timed out." })),
    }),
  );
}
