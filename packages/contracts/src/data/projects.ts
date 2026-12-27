/** A project shown on /curriculum, stored in the database and edited in the admin. */
interface Project {
  /** URL slug, e.g. /admin/content/projects/ai-agent-platform. */
  id: string;
  title: string;
  description: string;
  tech: string[];
  /** Optional link to the project; empty shows none. */
  url: string;
}

/** A project as the admin edits it, with its admin-only name and note. */
interface ProjectRecord extends Project {
  /** Admin only: how the admin lists it. Never shown on the site. */
  name: string;
  /** Admin only: what it is for. Never shown on the site. */
  note: string;
}

export type { Project, ProjectRecord };
