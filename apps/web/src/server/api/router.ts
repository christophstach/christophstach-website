import "server-only";
import { isAuthPath } from "../request-admission";
import { forward, isForwarded } from "./forward";
import { handleRobotsTxt } from "./robots";

/**
 * Answers the addresses that aren't pages: the few the site has itself, and the private
 * API's, handed on. Returns `undefined` for page routes so SSR handles them.
 */
export async function dispatchApiRequest(request: Request): Promise<Response | undefined> {
  const url = new URL(request.url);
  const { pathname } = url;
  const { method } = request;

  // Better Auth answers for its whole prefix, unknown addresses included.
  if (isAuthPath(pathname)) {
    return forward(request);
  }

  if (method === "GET" || method === "HEAD") {
    if (pathname === "/about-me") {
      return Response.redirect(new URL("/", url), 301);
    }

    if (pathname === "/robots.txt") {
      return handleRobotsTxt(request);
    }
  }

  return isForwarded(method, pathname) ? forward(request) : undefined;
}
