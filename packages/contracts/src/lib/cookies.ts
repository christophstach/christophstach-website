// Cookies both the site and the API read. The session's own is Better Auth's.

/** The color mode a visitor picked; Chrome gets a light one to print with. */
export const COLOR_MODE_COOKIE = "color-mode";

/** The session's cookie without and with https. */
export const SESSION_COOKIES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
] as const;

/** Decodes a percent-encoded cookie value, falling back to the raw value if malformed. */
export function safeDecodeCookieValue(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** A cookie's value from a Cookie header (or document.cookie), or undefined. */
export function readCookie(header: string | null | undefined, name: string): string | undefined {
  for (const part of header?.split(";") ?? []) {
    const separator = part.indexOf("=");

    if (separator > 0 && part.slice(0, separator).trim() === name) {
      return safeDecodeCookieValue(part.slice(separator + 1).trim());
    }
  }

  return undefined;
}
