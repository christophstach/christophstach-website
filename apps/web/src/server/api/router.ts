import "server-only";
import {
  handleAdminCoverLetterPdf,
  handleAdminCvPdf,
  handleAdminSentCvPdf,
  handleAdminSentLetterPdf,
  handleCollectorPush,
  handlePageChecks,
} from "./admin";
import { handleBetterAuth, handleDevSignIn, handleGithubSignIn } from "./auth";
import {
  handleCvHomeApi,
  handleCvWebsiteApi,
  handlePublicCvPdf,
  handleRobotsTxt,
  handleSitemapXml,
} from "./public";

function decodeSegment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

const COLLECTOR_PATTERN = /^\/api\/collectors\/([^/]+)$/u;
const ADMIN_CV_PATTERN = /^\/api\/admin\/cv\/([^/]+)$/u;
const ADMIN_LETTER_PDF_PATTERN = /^\/api\/admin\/cover-letters\/([^/]+)\/pdf$/u;
const ADMIN_SENT_CV_PATTERN = /^\/api\/admin\/applications\/([^/]+)\/sent-cv$/u;
const ADMIN_SENT_LETTER_PATTERN = /^\/api\/admin\/applications\/([^/]+)\/sent-letters\/([^/]+)$/u;

/**
 * Matches and executes HTTP API, auth, sitemap, robots.txt, and PDF endpoints.
 * Returns `undefined` for page routes so SSR handles them.
 */
export async function dispatchApiRequest(request: Request): Promise<Response | undefined> {
  const url = new URL(request.url);
  const { pathname } = url;
  const { method } = request;

  if (pathname === "/api/auth" || pathname.startsWith("/api/auth/")) {
    return handleBetterAuth(request);
  }

  if (pathname === "/about-me" && (method === "GET" || method === "HEAD")) {
    return Response.redirect(new URL("/", url), 301);
  }

  if (method === "GET" || method === "HEAD") {
    switch (pathname) {
      case "/auth/github":
        return handleGithubSignIn(request);
      case "/auth/dev":
        return handleDevSignIn(request);
      case "/robots.txt":
        return handleRobotsTxt(request);
      case "/sitemap.xml":
        return handleSitemapXml();
      case "/christoph-stach-cv.pdf":
        return handlePublicCvPdf(request);
      case "/api/cv-home":
        return handleCvHomeApi();
      case "/api/cv-website":
        return handleCvWebsiteApi();
      case "/api/admin/page-checks":
      case "/api/desk/page-checks":
        return handlePageChecks(request);
      default:
        break;
    }

    const adminCvMatch = ADMIN_CV_PATTERN.exec(pathname);
    if (adminCvMatch?.[1] !== undefined) {
      return handleAdminCvPdf(request, decodeSegment(adminCvMatch[1]));
    }

    const adminLetterMatch = ADMIN_LETTER_PDF_PATTERN.exec(pathname);
    if (adminLetterMatch?.[1] !== undefined) {
      return handleAdminCoverLetterPdf(request, decodeSegment(adminLetterMatch[1]));
    }

    const sentCvMatch = ADMIN_SENT_CV_PATTERN.exec(pathname);
    if (sentCvMatch?.[1] !== undefined) {
      return handleAdminSentCvPdf(request, decodeSegment(sentCvMatch[1]));
    }

    const sentLetterMatch = ADMIN_SENT_LETTER_PATTERN.exec(pathname);
    if (sentLetterMatch?.[1] !== undefined && sentLetterMatch[2] !== undefined) {
      return handleAdminSentLetterPdf(
        request,
        decodeSegment(sentLetterMatch[1]),
        decodeSegment(sentLetterMatch[2]),
      );
    }
  }

  if (method === "POST") {
    const collectorMatch = COLLECTOR_PATTERN.exec(pathname);
    if (collectorMatch?.[1] !== undefined) {
      return handleCollectorPush(request, decodeSegment(collectorMatch[1]));
    }
  }

  return undefined;
}
