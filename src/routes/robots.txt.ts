import type { APIHandler } from "filesystem-routing/api";
import { SITE_URL } from "../lib/site";

const STAGING_ROBOTS_TXT = "User-agent: *\nDisallow: /\n";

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

// Dynamic robots.txt so staging always disallows crawling while production
// advertises the canonical sitemap. Served by the Worker so middleware headers
// (including staging X-Robots-Tag) apply uniformly.
export const GET: APIHandler = ({ request }) => {
  const isStaging = new URL(request.url).hostname === "staging.christophstach.dev";

  return new Response(isStaging ? STAGING_ROBOTS_TXT : PRODUCTION_ROBOTS_TXT, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
