import { paths } from "@christophstach/contracts/lib/paths";
import { SITE_URL } from "@christophstach/contracts/lib/site";
import { Effect } from "effect";
import { loadPublicSitemapUpdatedAtEffect } from "./cv-content.ts";

interface SitemapEntry {
  readonly path: string;
  readonly priority: string;
  /** The page shows CV content, so it changes when that does. */
  readonly cv: boolean;
}

const PUBLIC_SITEMAP_ENTRIES: readonly SitemapEntry[] = [
  { path: "/", priority: "1.0", cv: true },
  { path: "/curriculum", priority: "0.8", cv: true },
  { path: paths.privacyPolicy(), priority: "0.1", cv: false },
];

function formatSitemapXml(updatedAt: string | null): string {
  const lastmod = updatedAt === null ? undefined : updatedAt.slice(0, 10);
  const urls = PUBLIC_SITEMAP_ENTRIES.map((entry) => {
    const loc = `${SITE_URL}${entry.path}`;
    const lastmodTag =
      lastmod === undefined || !entry.cv ? "" : `\n    <lastmod>${lastmod}</lastmod>`;

    return `  <url>\n    <loc>${loc}</loc>${lastmodTag}\n    <priority>${entry.priority}</priority>\n  </url>`;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** The sitemap; without the database it goes out without dates. */
export const sitemapEffect = loadPublicSitemapUpdatedAtEffect().pipe(
  Effect.orElseSucceed((): string | null => null),
  Effect.map(formatSitemapXml),
);
