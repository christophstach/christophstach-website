import "server-only";
import { SITE_URL } from "../../lib/site";
import { isProductionRequest } from "../../lib/stage";
import { siteEnv } from "../env";

const NON_PRODUCTION_ROBOTS_TXT = "User-agent: *\nDisallow: /\n";

const PRODUCTION_ROBOTS_TXT = [
  "User-agent: *",
  "Allow: /",
  "Disallow: /api/",
  "Disallow: /auth/",
  "Disallow: /admin/",
  "Disallow: /admin",
  "Disallow: /login",
  "Disallow: /cv-print",
  "",
  `Sitemap: ${SITE_URL}/sitemap.xml`,
  "",
].join("\n");

export function handleRobotsTxt(request: Request): Response {
  const production = isProductionRequest(new URL(request.url), siteEnv().APP_STAGE);

  return new Response(production ? PRODUCTION_ROBOTS_TXT : NON_PRODUCTION_ROBOTS_TXT, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
