type QueryValue = string | number | boolean | null | undefined;
type QueryRecord = Record<string, QueryValue>;

function appendQuery(base: string, query?: QueryRecord): string {
  if (query === undefined) {
    return base;
  }

  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }

  const serialized = params.toString();
  return serialized === "" ? base : `${base}?${serialized}`;
}

function segment(value: string): string {
  return encodeURIComponent(value);
}

interface CollectionPath {
  (query?: QueryRecord): string;
  (id: string, query?: QueryRecord): string;
}

function collection(base: string): CollectionPath {
  return (idOrQuery?: string | QueryRecord, maybeQuery?: QueryRecord): string => {
    if (typeof idOrQuery === "string") {
      return appendQuery(`${base}/${segment(idOrQuery)}`, maybeQuery);
    }

    return appendQuery(base, idOrQuery);
  };
}

const postingsBase = collection("/admin/postings");
const postingsPath = Object.assign(postingsBase, {
  scoring: (query?: QueryRecord) => appendQuery("/admin/postings/scoring", query),
});

const contentPath = Object.assign((query?: QueryRecord) => appendQuery("/admin/content", query), {
  profile: (query?: QueryRecord) => appendQuery("/admin/content/profile", query),
  experience: collection("/admin/content/experience"),
  education: collection("/admin/content/education"),
  skills: collection("/admin/content/skills"),
  projects: collection("/admin/content/projects"),
});

function sentPrintPath(
  id: string,
  letterOrQuery?: string | QueryRecord,
  query?: QueryRecord,
): string {
  if (typeof letterOrQuery === "string") {
    return appendQuery(`/admin/sent-print/${segment(id)}/${segment(letterOrQuery)}`, query);
  }

  return appendQuery(`/admin/sent-print/${segment(id)}`, letterOrQuery);
}

const adminPath = Object.assign((query?: QueryRecord) => appendQuery("/admin", query), {
  applications: collection("/admin/applications"),
  collectors: collection("/admin/collectors"),
  companies: collection("/admin/companies"),
  content: contentPath,
  "cover-letters": collection("/admin/cover-letters"),
  cvs: collection("/admin/cvs"),
  postings: postingsPath,
  "cv-print": (id: string, query?: QueryRecord) =>
    appendQuery(`/admin/cv-print/${segment(id)}`, query),
  "cover-letter-print": (id: string, query?: QueryRecord) =>
    appendQuery(`/admin/cover-letter-print/${segment(id)}`, query),
  "sent-print": sentPrintPath,
});

/** Type-safe URL builders for every application route. */
export const paths = Object.assign((query?: QueryRecord) => appendQuery("/", query), {
  curriculum: (query?: QueryRecord) => appendQuery("/curriculum", query),
  legalNotice: (query?: QueryRecord) => appendQuery("/legal-notice", query),
  privacyPolicy: (query?: QueryRecord) => appendQuery("/privacy-policy", query),
  login: (query?: QueryRecord) => appendQuery("/login", query),
  "cv-print": (query?: QueryRecord) => appendQuery("/cv-print", query),
  admin: adminPath,
});
