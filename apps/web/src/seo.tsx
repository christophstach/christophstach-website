import { type HeadTag, useHead } from "@solidjs/web";
import { SITE_OWNER, SITE_URL, normalizePathname } from "./lib/site";

const OG_IMAGE = `${SITE_URL}/images/og.png`;

// Every page names the same two entities, so crawlers join the pages into one graph.
const HOME_URL = `${SITE_URL}/`;
const WEBSITE_ID = `${HOME_URL}#website`;
const PERSON_ID = `${HOME_URL}#person`;

const DEFAULT_DESCRIPTION =
  "Christoph Stach is a senior software engineer based in Berlin with a strong background in web development, who owns the Python platform behind LLM agents at MBition (Mercedes-Benz).";

const DEFAULT_PERSON = {
  jobTitle: "Senior Software Engineer",
  worksFor: "MBition GmbH (Mercedes-Benz)",
  knowsAbout: [
    "Vue",
    "Nuxt",
    "React",
    "Next.js",
    "Remix",
    "TypeScript",
    "Tailwind CSS",
    "Python",
    "NestJS",
    "Node.js",
    "LLM Agents",
    "Retrieval-Augmented Generation",
    "LangChain",
    "Model Context Protocol",
    "Agent-to-Agent Protocol",
    "PostgreSQL",
    "MongoDB",
    "Docker",
    "Kubernetes",
    "Continuous Integration",
  ],
};

export interface SiteMetaPerson {
  jobTitle?: string | undefined;
  worksFor?: string | undefined;
  knowsAbout?: readonly string[] | undefined;
}

export interface SiteMetaProps {
  /** The page's path, e.g. "/curriculum", for the canonical URL. */
  path: string;
  /** The page title, shown as "<title> · Christoph Stach"; none shows the name alone. */
  title?: string | undefined;
  /** The meta/OpenGraph description; defaults to the site summary. */
  description?: string | undefined;
  /** The title for link previews; defaults to the site name. */
  ogTitle?: string | undefined;
  /** OpenGraph locale, e.g. "en_US" or "de_DE"; defaults to "en_US". */
  ogLocale?: string | undefined;
  /** When true, marks the page noindex and omits canonical, OG/Twitter tags, and JSON-LD. */
  noindex?: boolean | undefined;
  /** A robots directive, e.g. "noindex, nofollow". */
  robots?: string | undefined;
  /** When true, the page is about the site's owner: its JSON-LD is a ProfilePage. */
  profile?: boolean | undefined;
  /** Optional dynamic overrides for the owner's Person JSON-LD. */
  person?: SiteMetaPerson | undefined;
}

function buildPerson(person?: SiteMetaPerson) {
  const trimmedTitle = person?.jobTitle?.trim();
  const jobTitle =
    trimmedTitle !== undefined && trimmedTitle !== "" ? trimmedTitle : DEFAULT_PERSON.jobTitle;
  const trimmedWorksFor = person?.worksFor?.trim();
  const worksFor =
    trimmedWorksFor !== undefined && trimmedWorksFor !== ""
      ? trimmedWorksFor
      : DEFAULT_PERSON.worksFor;
  const knowsAbout =
    person?.knowsAbout !== undefined && person.knowsAbout.length > 0
      ? person.knowsAbout
      : DEFAULT_PERSON.knowsAbout;

  return {
    "@type": "Person",
    "@id": PERSON_ID,
    name: SITE_OWNER.name,
    url: HOME_URL,
    // Crawler-facing copy of the hero portrait, in a format every crawler reads.
    // Keep it in sync with public/images/hero.webp.
    image: `${SITE_URL}/images/hero.png`,
    jobTitle,
    description: DEFAULT_DESCRIPTION,
    worksFor: { "@type": "Organization", name: worksFor },
    address: {
      "@type": "PostalAddress",
      addressLocality: SITE_OWNER.postalCodeCity,
      addressCountry: "DE",
    },
    alumniOf: { "@type": "CollegeOrUniversity", name: "HTW Berlin" },
    knowsAbout,
    sameAs: [SITE_OWNER.linkedinUrl, SITE_OWNER.githubUrl],
  };
}

interface PageEntity {
  canonical: string;
  title: string;
  description: string;
  locale: string;
  profile: boolean;
}

/** JSON for a script element: no "<" or "&" that the HTML parser could act on. */
function serializeJsonLd(data: object): string {
  return JSON.stringify(data)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026");
}

/** The site, its owner and this page as one linked JSON-LD graph. */
function buildJsonLd(page: PageEntity, person?: SiteMetaPerson): string {
  return serializeJsonLd({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        url: HOME_URL,
        name: SITE_OWNER.name,
        publisher: { "@id": PERSON_ID },
      },
      buildPerson(person),
      {
        "@type": page.profile ? "ProfilePage" : "WebPage",
        "@id": `${page.canonical}#webpage`,
        url: page.canonical,
        name: page.title,
        description: page.description,
        inLanguage: page.locale.replace("_", "-"),
        isPartOf: { "@id": WEBSITE_ID },
        ...(page.profile ? { mainEntity: { "@id": PERSON_ID } } : {}),
      },
    ],
  });
}

/**
 * Registers per-page head tags via Solid 2's native `useHead`: title,
 * description, link previews, canonical URL, and JSON-LD.
 */
export function SiteMeta(props: SiteMetaProps) {
  useHead(() => {
    const normalizedPath = normalizePathname(props.path);
    const canonical = `${SITE_URL}${normalizedPath}`;
    const description = props.description ?? DEFAULT_DESCRIPTION;
    const isNoindex =
      props.noindex ?? (props.robots !== undefined && /\bnoindex\b/iu.test(props.robots));
    const robotsContent =
      props.robots ?? (props.noindex === true ? "noindex, nofollow" : undefined);
    const title =
      props.title === undefined ? SITE_OWNER.name : `${props.title} · ${SITE_OWNER.name}`;

    const tags: HeadTag[] = [
      { tag: "title", props: { children: title } },
      { tag: "meta", props: { name: "description", content: description } },
    ];

    if (robotsContent !== undefined) {
      tags.push({ tag: "meta", props: { name: "robots", content: robotsContent } });
    }

    if (!isNoindex) {
      const locale = props.ogLocale ?? "en_US";

      tags.push(
        { tag: "meta", props: { property: "og:type", content: "website" } },
        { tag: "meta", props: { property: "og:site_name", content: SITE_OWNER.name } },
        { tag: "meta", props: { property: "og:title", content: props.ogTitle ?? SITE_OWNER.name } },
        { tag: "meta", props: { property: "og:description", content: description } },
        { tag: "meta", props: { property: "og:url", content: canonical } },
        { tag: "meta", props: { property: "og:locale", content: locale } },
        { tag: "meta", props: { property: "og:image", content: OG_IMAGE } },
        { tag: "meta", props: { property: "og:image:width", content: "1200" } },
        { tag: "meta", props: { property: "og:image:height", content: "630" } },
        { tag: "meta", props: { property: "og:image:type", content: "image/png" } },
        {
          tag: "meta",
          props: {
            property: "og:image:alt",
            content: "Christoph Stach — Senior Software Engineer based in Berlin",
          },
        },
        { tag: "meta", props: { name: "twitter:card", content: "summary_large_image" } },
        { tag: "meta", props: { name: "twitter:image", content: OG_IMAGE } },
        { tag: "link", props: { rel: "canonical", href: canonical } },
        {
          tag: "script",
          // One key on every page, so navigating replaces the graph instead of adding another.
          key: "site-jsonld",
          props: {
            type: "application/ld+json",
            children: buildJsonLd(
              { canonical, title, description, locale, profile: props.profile === true },
              props.person,
            ),
          },
        },
      );
    }

    return tags;
  });

  return null;
}
