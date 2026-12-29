import { COLOR_MODE_SCRIPT } from "./color-mode-script";
import { HydrationScript } from "@solidjs/web";
import type { ParentProps } from "solid-js";
import { THEME_COLORS } from "./lib/color-mode";
import { resolveScriptNonce } from "./lib/script-nonce";
import boldLatin from "@fontsource/epilogue/files/epilogue-latin-700-normal.woff2?url";
import regularLatin from "@fontsource/epilogue/files/epilogue-latin-400-normal.woff2?url";

// The document shell, picked up by the src/Document.* convention. It stays
// cookie-independent on SSR so public pages can be edge cached; the inline
// head script resolves the `color-mode` cookie synchronously before first paint.
export default function Document(props: ParentProps) {
  const scriptNonce = resolveScriptNonce();

  return (
    <html lang="en">
      <head>
        <script nonce={scriptNonce} innerHTML={COLOR_MODE_SCRIPT} />
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/* The weights every page renders first: its text and its heading. */}
        <link
          rel="preload"
          as="font"
          type="font/woff2"
          crossorigin="anonymous"
          href={regularLatin}
        />
        <link rel="preload" as="font" type="font/woff2" crossorigin="anonymous" href={boldLatin} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="icon" sizes="any" href="/favicon.ico" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.webmanifest" />
        {/* One tag per system scheme, so the browser chrome matches before hydration. */}
        <meta
          name="theme-color"
          media="(prefers-color-scheme: light)"
          content={THEME_COLORS.light}
        />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content={THEME_COLORS.dark} />
        <HydrationScript />
      </head>
      <body>{props.children}</body>
    </html>
  );
}
