import "server-only";
import { Effect } from "effect";
import { env } from "../env";
import type { CvHome, CvWebsite } from "../../data/public-api";
import { paths } from "../../lib/paths";
import { SITE_URL } from "../../lib/site";
import { isProductionRequest } from "../../lib/stage";
import { loadCvHomeEffect, loadPublicSitemapUpdatedAtEffect } from "../cv-content";
import { renderPdfEffect } from "../cv-pdf";
import { printStoredCvEffect, requireMarkedCvEffect } from "../cvs";
import { runApiEffect } from "../effect";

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

interface SitemapEntry {
  readonly path: string;
  readonly priority: string;
}

const PUBLIC_SITEMAP_ENTRIES: readonly SitemapEntry[] = [
  { path: "/", priority: "1.0" },
  { path: "/curriculum", priority: "0.8" },
];

function formatSitemapXml(updatedAt: string | null): string {
  const lastmod = updatedAt === null ? undefined : updatedAt.slice(0, 10);
  const urls = PUBLIC_SITEMAP_ENTRIES.map((entry) => {
    const loc = `${SITE_URL}${entry.path}`;
    const lastmodTag = lastmod === undefined ? "" : `\n    <lastmod>${lastmod}</lastmod>`;

    return `  <url>\n    <loc>${loc}</loc>${lastmodTag}\n    <priority>${entry.priority}</priority>\n  </url>`;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function handleRobotsTxt(request: Request): Response {
  const url = new URL(request.url);
  const production = isProductionRequest(url, env.APP_STAGE);

  return new Response(production ? PRODUCTION_ROBOTS_TXT : NON_PRODUCTION_ROBOTS_TXT, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

export function handleSitemapXml(): Promise<Response> {
  return runApiEffect(
    loadPublicSitemapUpdatedAtEffect().pipe(
      Effect.orElseSucceed((): string | null => null),
      Effect.map(
        (updatedAt) =>
          new Response(formatSitemapXml(updatedAt), {
            status: 200,
            headers: {
              "Content-Type": "application/xml; charset=utf-8",
            },
          }),
      ),
    ),
  );
}

export function handlePublicCvPdf(request: Request): Promise<Response> {
  return runApiEffect(
    renderPdfEffect(request, paths["cv-print"]()).pipe(
      Effect.map(
        (pdf) =>
          new Response(new Uint8Array(pdf), {
            headers: {
              "Content-Type": "application/pdf",
              "Content-Disposition": 'inline; filename="christoph-stach-cv.pdf"',
            },
          }),
      ),
    ),
  );
}

export function handleCvHomeApi(): Promise<Response> {
  return runApiEffect(
    loadCvHomeEffect().pipe(
      Effect.map(({ experience, skillGroups }) => {
        const body: CvHome = {
          experience,
          skills: skillGroups,
        };

        return Response.json(body);
      }),
    ),
  );
}

export function handleCvWebsiteApi(): Promise<Response> {
  return runApiEffect(
    Effect.gen(function* () {
      const marked = yield* requireMarkedCvEffect("isWebsite");
      const { experience, education, projects } = yield* printStoredCvEffect(marked);
      const body: CvWebsite = { experience, education, projects };

      return Response.json(body);
    }),
  );
}
