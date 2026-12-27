import { getRequestEvent, isServer } from "@solidjs/web";
import { readCookie } from "@christophstach/contracts/lib/cookies";

/**
 * A cookie of the current page: the request's on the server, the document's
 * in the browser, so both sides of a hydration read the same value.
 */
export function pageCookie(name: string): string | undefined {
  const header = isServer ? getRequestEvent()?.request.headers.get("cookie") : document.cookie;

  return readCookie(header, name);
}

export { readCookie, safeDecodeCookieValue } from "@christophstach/contracts/lib/cookies";
