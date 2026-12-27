import { Effect } from "effect";
import {
  COLOR_MODE_COOKIE,
  SESSION_COOKIES,
  readCookie,
} from "@christophstach/contracts/lib/cookies";
import { getBindings } from "../bindings.ts";
import { PdfRenderError, ServiceUnavailableError } from "../effect/errors.ts";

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

/**
 * Chrome through the Browser Run binding, locally too: `alchemy dev` serves the
 * binding with a Chrome of its own. workerd can't start a program itself.
 */
async function launchBrowser(): Promise<PdfBrowser> {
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

const renderEffect = Effect.fn("print.render")(({
  url,
  cookies,
}: RenderJob): Effect.Effect<Uint8Array, PdfRenderError | ServiceUnavailableError> => {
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
});

/**
 * Prints a page of this site to PDF as an Effect. Pass `withSession` for pages
 * under /admin, so Chrome gets past the admin guard with the requester's session.
 */
export const renderPdfEffect = Effect.fn("print.renderPdf")((
  request: Request,
  path: string,
  withSession?: boolean,
): Effect.Effect<Uint8Array, PdfRenderError | ServiceUnavailableError> => {
  const cookies = new Map([[COLOR_MODE_COOKIE, "light"]]);
  if (withSession === true) {
    const cookieHeader = request.headers.get("cookie");
    for (const cookieName of SESSION_COOKIES) {
      const session = readCookie(cookieHeader, cookieName);
      if (session !== undefined && session !== "") {
        cookies.set(cookieName, session);
      }
    }
  }

  // Private renders never share session cookies or browser state between jobs.
  return renderEffect({ url: new URL(path, request.url).href, cookies });
});
