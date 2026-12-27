import { Outlet, createFileRoute, useLocation } from "@tanstack/solid-router";
import { SiteLayout } from "../components/SiteLayout";
import { paths } from "../lib/paths";
import { normalizePathname } from "../lib/site";
import { SiteMeta } from "../seo";

interface PageMetaConfig {
  title: string;
  description?: string;
  ogTitle?: string;
  ogLocale?: string;
  noindex?: boolean;
  /** The page is about the site's owner. */
  profile?: boolean;
}

const PAGE_META: Partial<Record<string, PageMetaConfig>> = {
  [paths()]: {
    title: "Senior Software Engineer in Berlin",
    ogTitle: "Christoph Stach, Senior Software Engineer in Berlin",
    profile: true,
  },
  [paths.curriculum()]: {
    title: "Curriculum",
    ogTitle: "Curriculum · Christoph Stach",
    description:
      "Professional experience, education, and selected projects of Christoph Stach, Senior Software Engineer based in Berlin.",
    profile: true,
  },
  [paths.impressum()]: {
    title: "Impressum",
    description:
      "Impressum und Angaben gemäß § 5 DDG sowie § 18 Abs. 2 MStV für christophstach.dev.",
    ogLocale: "de_DE",
    noindex: true,
  },
  [paths.datenschutz()]: {
    title: "Datenschutz",
    ogTitle: "Datenschutz · Christoph Stach",
    description: "Datenschutzerklärung gemäß Art. 13 DSGVO und § 25 TDDDG für christophstach.dev.",
    ogLocale: "de_DE",
  },
  [paths.login()]: {
    title: "Sign in",
    noindex: true,
  },
};

function Site() {
  const location = useLocation();
  const pathname = () => normalizePathname(location().pathname);
  const page = () => PAGE_META[pathname()];

  return (
    <SiteLayout>
      <SiteMeta
        path={pathname()}
        title={page()?.title}
        description={page()?.description}
        ogTitle={page()?.ogTitle}
        ogLocale={page()?.ogLocale}
        noindex={page()?.noindex}
        profile={page()?.profile}
      />
      <Outlet />
    </SiteLayout>
  );
}

export const Route = createFileRoute("/_site")({
  component: Site,
});
