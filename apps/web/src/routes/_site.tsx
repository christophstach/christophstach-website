import { Outlet, createFileRoute, useLocation } from "@tanstack/solid-router";
import { SiteLayout } from "../components/SiteLayout";
import { paths } from "../lib/paths";
import { normalizePathname } from "../lib/site";
import { SiteMeta } from "../seo";

interface PageMetaConfig {
  title: string;
  description?: string;
  ogTitle?: string;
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
  [paths.legalNotice()]: {
    title: "Legal notice",
    description:
      "Legal notice (Impressum) for christophstach.dev according to § 5 DDG and § 18 (2) MStV.",
    noindex: true,
  },
  [paths.privacyPolicy()]: {
    title: "Privacy policy",
    ogTitle: "Privacy policy · Christoph Stach",
    description:
      "How christophstach.dev processes personal data and uses cookies, according to Art. 13 GDPR and § 25 TDDDG.",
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
