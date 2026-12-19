import { COLOR_MODE_SCRIPT } from "./color-mode-script";
import { HydrationScript, getRequestEvent, isServer } from "@solidjs/web";
import type { ParentProps } from "solid-js";
import { THEME_COLORS } from "./lib/color-mode";
import monoLatin from "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2?url";
import plexLatin from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2?url";

function resolveScriptNonce(): string | undefined {
  if (!isServer) {
    return undefined;
  }

  const event = getRequestEvent();
  if (event === undefined) {
    return undefined;
  }

  const raw: unknown = Reflect.get(event, "nonce");
  if (typeof raw === "string" && raw.length > 0) {
    return raw;
  }

  if (typeof raw === "object" && raw !== null) {
    const script: unknown = Reflect.get(raw, "script");
    if (typeof script === "string" && script.length > 0) {
      return script;
    }
  }

  return undefined;
}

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
        {/* The latin regular of both fonts, which every page renders first. */}
        <link rel="preload" as="font" type="font/woff2" crossorigin="anonymous" href={monoLatin} />
        <link rel="preload" as="font" type="font/woff2" crossorigin="anonymous" href={plexLatin} />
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
