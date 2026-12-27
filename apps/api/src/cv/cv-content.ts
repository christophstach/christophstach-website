import { Effect } from "effect";
import { asc, desc, eq, max, or, sql } from "drizzle-orm";
import type {
  CvContent,
  EntryRecord,
  SkillGroup,
  SkillGroupRecord,
  TimelineEntry,
} from "@christophstach/contracts/data/cv";
import {
  cvEntries,
  cvEntryPicks,
  cvProfile,
  cvs,
  projects,
  skillGroups,
} from "../../server/db/schema.ts";
import type { DatabaseClient } from "../db.ts";
import { type Database, dbQuery, isUniqueViolation } from "../effect/db.ts";
import {
  type ConfigError,
  ConflictError,
  type DatabaseError,
  NotFoundError,
} from "../effect/errors.ts";
import { loadProfileEffect } from "../profile/profile.ts";
import { stored } from "../stored/cv.ts";
import { listProjectsEffect } from "./projects.ts";

type EntryRow = typeof cvEntries.$inferSelect;

type SaveEntryOutcome = { ok: true } | { ok: false; reason: "conflict" | "not_found" };

type DeleteEntryOutcome = { ok: true } | { ok: false; reason: "not_found" };

interface CvHomeExperience {
  from: string;
  to?: string;
  organization: string;
}

interface CvHomePersonSummary {
  jobTitle: string;
  worksFor: string;
  knowsAbout: string[];
}

interface CvHomeSummary {
  experience: CvHomeExperience[];
  degreeCount: number;
  skillGroups: SkillGroup[];
  personSummary: CvHomePersonSummary;
}

/** Matches academic degrees so apprenticeships aren't counted as degrees. */
const DEGREE_TITLE =
  /\b(?:b\.?\s*sc|m\.?\s*sc|b\.?\s*a|m\.?\s*a|b\.?\s*eng|m\.?\s*eng|ph\.?\s*d|bachelor|master|diplom|degree)\b/iu;

function toRecord(row: EntryRow): EntryRecord {
  return {
    id: row.id,
    section: row.section,
    name: row.name,
    note: row.note,
    title: row.title,
    organization: row.organization,
    location: row.location,
    from: row.from,
    to: row.to,
    tech: row.tech,
    bullets: row.bullets,
    links: row.links,
  };
}

/** The shape the site renders: empty fields left out, bullets keyed by id. */
function toTimelineEntry(record: EntryRecord): TimelineEntry {
  return {
    id: record.id,
    title: record.title,
    organization: record.organization,
    ...(record.location ? { location: record.location } : {}),
    from: record.from,
    ...(record.to ? { to: record.to } : {}),
    ...(record.tech.length > 0 ? { tech: record.tech } : {}),
    bullets: Object.fromEntries(record.bullets.map((bullet) => [bullet.id, bullet.text])),
    ...(record.links.length > 0 ? { links: record.links } : {}),
  };
}

function entryNotFound(id: string): NotFoundError {
  return new NotFoundError({ message: `No CV entry "${id}".` });
}

/** Content changed, so every CV's page check is out of date. */
function forgetPageChecks(tx: DatabaseClient) {
  return tx.update(cvs).set({ pageFillsBuild: "" });
}

/** Takes bullets an entry no longer has out of every CV that picks them. */
function dropBullets(tx: DatabaseClient, entryId: string, keep: string[]) {
  return tx
    .update(cvEntryPicks)
    .set({
      bullets: sql`(select json_group_array(value) from json_each(${cvEntryPicks.bullets}) where value in (select value from json_each(${JSON.stringify(keep)})))`,
    })
    .where(eq(cvEntryPicks.entryId, entryId));
}

function entryColumns(entry: EntryRecord) {
  return {
    name: entry.name,
    note: entry.note,
    title: entry.title,
    organization: entry.organization,
    location: entry.location,
    from: entry.from,
    to: entry.to,
    tech: entry.tech,
    bullets: entry.bullets,
    links: entry.links,
    updatedAt: new Date(),
  };
}

/** All timeline entries, newest first, as the admin edits them. */
const listEntriesEffect = Effect.fn("cvContent.listEntries")(function* (): Effect.fn.Return<
  EntryRecord[],
  DatabaseError | ConfigError,
  Database
> {
  const rows = yield* dbQuery(
    (db) => db.select().from(cvEntries).orderBy(desc(cvEntries.from), asc(cvEntries.id)),
    "Failed to list CV entries.",
  ).pipe(stored.entries);

  return rows.map((row) => toRecord(row));
});

/** All skill groups, in order, as the admin edits them. */
const listSkillGroupsEffect = Effect.fn("cvContent.listSkillGroups")(function* (): Effect.fn.Return<
  SkillGroupRecord[],
  DatabaseError | ConfigError,
  Database
> {
  const rows = yield* dbQuery(
    (db) => db.select().from(skillGroups).orderBy(asc(skillGroups.position), asc(skillGroups.id)),
    "Failed to list skill groups.",
  ).pipe(stored.skills);

  return rows.map((row) => ({
    label: row.id,
    name: row.name,
    note: row.note,
    title: row.title,
    items: row.items,
  }));
});

/**
 * Everything CVs pick from, in the shapes the site renders. Each field is
 * copied by name, so admin-only names and notes never reach the site or the PDF.
 */
const loadCvContentEffect = Effect.fn("cvContent.loadCvContent")(function* (): Effect.fn.Return<
  CvContent,
  DatabaseError | ConfigError,
  Database
> {
  const [profile, entries, skills, projectList] = yield* Effect.all(
    [loadProfileEffect(), listEntriesEffect(), listSkillGroupsEffect(), listProjectsEffect()],
    { concurrency: "unbounded" },
  );

  return {
    profile,
    experience: entries
      .filter((entry) => entry.section === "experience")
      .map((entry) => toTimelineEntry(entry)),
    education: entries
      .filter((entry) => entry.section === "education")
      .map((entry) => toTimelineEntry(entry)),
    skills: skills.map((group) => ({
      label: group.label,
      title: group.title,
      items: group.items,
    })),
    projects: projectList.map((project) => ({
      id: project.id,
      title: project.title,
      description: project.description,
      tech: project.tech,
      url: project.url,
    })),
  };
});

/**
 * Lean public query for the home page and single-source Person JSON-LD: selects
 * only entry dates/titles/organizations, skill groups, and profile role — never
 * bullets, links, admin notes, or projects.
 */
const loadCvHomeEffect = Effect.fn("cvContent.loadCvHome")(function* (): Effect.fn.Return<
  CvHomeSummary,
  DatabaseError | ConfigError,
  Database
> {
  const [entryRows, skillRows, profileRows] = yield* Effect.all(
    [
      dbQuery(
        (db) =>
          db
            .select({
              section: cvEntries.section,
              title: cvEntries.title,
              organization: cvEntries.organization,
              from: cvEntries.from,
              to: cvEntries.to,
            })
            .from(cvEntries)
            .orderBy(desc(cvEntries.from), asc(cvEntries.id)),
        "Failed to load CV home entries.",
      ),
      dbQuery(
        (db) =>
          db
            .select({
              id: skillGroups.id,
              title: skillGroups.title,
              items: skillGroups.items,
            })
            .from(skillGroups)
            .orderBy(asc(skillGroups.position), asc(skillGroups.id)),
        "Failed to load CV home skill groups.",
      ).pipe(stored.homeSkills),
      dbQuery(
        (db) => db.select({ role: cvProfile.role }).from(cvProfile).where(eq(cvProfile.id, 1)),
        "Failed to load CV home profile.",
      ),
    ],
    { concurrency: "unbounded" },
  );

  const experienceRows = entryRows.filter((row) => row.section === "experience");
  const educationRows = entryRows.filter((row) => row.section === "education");
  const matchedDegrees = educationRows.filter((row) => DEGREE_TITLE.test(row.title));
  const degreeCount = matchedDegrees.length > 0 ? matchedDegrees.length : educationRows.length;

  const groups: SkillGroup[] = skillRows.map((row) => ({
    label: row.id,
    title: row.title,
    items: row.items,
  }));

  const currentJob = experienceRows.find((row) => row.to === "") ?? experienceRows[0];
  const profileRole = profileRows[0]?.role ?? "";

  return {
    experience: experienceRows.map(({ from, to, organization }) =>
      to === "" ? { from, organization } : { from, to, organization },
    ),
    degreeCount,
    skillGroups: groups,
    personSummary: {
      jobTitle:
        currentJob?.title !== undefined && currentJob.title !== "" ? currentJob.title : profileRole,
      worksFor: currentJob?.organization ?? "",
      knowsAbout: [...new Set(groups.flatMap((group) => group.items))],
    },
  };
});

/**
 * Latest `updatedAt` ISO date string across public CV tables (`cv_profile`,
 * `cv_entries`, `projects`, and public `cvs`; `skill_groups` has no timestamp
 * column), or `null` if no rows exist.
 */
const loadPublicSitemapUpdatedAtEffect = Effect.fn("cvContent.loadPublicSitemapUpdatedAt")(
  function* (): Effect.fn.Return<string | null, DatabaseError | ConfigError, Database> {
    const [profileMax, entriesMax, projectsMax, cvsMax] = yield* Effect.all(
      [
        dbQuery(
          (db) => db.select({ updatedAt: max(cvProfile.updatedAt) }).from(cvProfile),
          "Failed to load CV profile update time.",
        ).pipe(stored.dates),
        dbQuery(
          (db) => db.select({ updatedAt: max(cvEntries.updatedAt) }).from(cvEntries),
          "Failed to load CV entries update time.",
        ).pipe(stored.dates),
        dbQuery(
          (db) => db.select({ updatedAt: max(projects.updatedAt) }).from(projects),
          "Failed to load projects update time.",
        ).pipe(stored.dates),
        dbQuery(
          (db) =>
            db
              .select({ updatedAt: max(cvs.updatedAt) })
              .from(cvs)
              .where(or(eq(cvs.isPrimary, true), eq(cvs.isWebsite, true))),
          "Failed to load public CVs update time.",
        ).pipe(stored.dates),
      ],
      { concurrency: "unbounded" },
    );

    const candidates = [
      profileMax[0]?.updatedAt,
      entriesMax[0]?.updatedAt,
      projectsMax[0]?.updatedAt,
      cvsMax[0]?.updatedAt,
    ].filter((value): value is Date => value instanceof Date && !Number.isNaN(value.getTime()));

    if (candidates.length === 0) {
      return null;
    }

    const latest = candidates.reduce((newest, candidate) =>
      candidate.getTime() > newest.getTime() ? candidate : newest,
    );

    return latest.toISOString();
  },
);

/** The entry with this id; a 404 error if there is none. */
const requireEntryEffect = Effect.fn("cvContent.requireEntry")(function* (
  id: string,
): Effect.fn.Return<EntryRecord, NotFoundError | DatabaseError | ConfigError, Database> {
  const [row] = yield* dbQuery(
    (db) => db.select().from(cvEntries).where(eq(cvEntries.id, id)),
    `Failed to load CV entry "${id}".`,
  ).pipe(stored.entries);

  if (!row) {
    return yield* entryNotFound(id);
  }

  return toRecord(row);
});

/**
 * Creates an entry (409 if the id is taken) or updates one (404 if missing).
 * Its section never changes. Bullets it no longer has leave the CVs.
 */
const saveEntryEffect = Effect.fn("cvContent.saveEntry")(function* (
  entry: EntryRecord,
  { create }: { create: boolean },
): Effect.fn.Return<void, ConflictError | NotFoundError | DatabaseError | ConfigError, Database> {
  const outcome = yield* dbQuery<SaveEntryOutcome>(async (tx) => {
    const write = create
      ? tx
          .insert(cvEntries)
          .values({ id: entry.id, section: entry.section, ...entryColumns(entry) })
          .returning({ id: cvEntries.id })
      : tx
          .update(cvEntries)
          .set(entryColumns(entry))
          .where(eq(cvEntries.id, entry.id))
          .returning({ id: cvEntries.id });
    const [written] = await tx.batch([
      write,
      dropBullets(
        tx,
        entry.id,
        entry.bullets.map((bullet) => bullet.id),
      ),
      forgetPageChecks(tx).where(
        sql`exists (select 1 from ${cvEntries} where ${cvEntries.id}=${entry.id})`,
      ),
    ]);
    if (written.length === 0) return { ok: false, reason: "not_found" };
    return { ok: true };
  }, `Failed to save CV entry "${entry.id}".`).pipe(
    Effect.catchTag("DatabaseError", (error): Effect.Effect<never, ConflictError | DatabaseError> =>
      isUniqueViolation(error)
        ? new ConflictError({ message: `CV entry "${entry.id}" exists.`, cause: error })
        : error,
    ),
  );

  if (!outcome.ok) {
    if (outcome.reason === "conflict") {
      return yield* new ConflictError({ message: `CV entry "${entry.id}" exists.` });
    }

    return yield* entryNotFound(entry.id);
  }

  return undefined;
});

/** Deletes an entry and takes it out of every CV. */
const deleteEntryEffect = Effect.fn("cvContent.deleteEntry")(function* (
  id: string,
): Effect.fn.Return<void, NotFoundError | DatabaseError | ConfigError, Database> {
  const outcome = yield* dbQuery<DeleteEntryOutcome>(async (tx) => {
    // The composite foreign key cascades to cv_entry_picks.
    const [, deleted] = await tx.batch([
      forgetPageChecks(tx).where(
        sql`exists (select 1 from ${cvEntries} where ${cvEntries.id}=${id})`,
      ),
      tx.delete(cvEntries).where(eq(cvEntries.id, id)).returning({ id: cvEntries.id }),
    ]);
    if (deleted.length === 0) return { ok: false, reason: "not_found" };
    return { ok: true };
  }, `Failed to delete CV entry "${id}".`);

  if (!outcome.ok) {
    return yield* entryNotFound(id);
  }

  return undefined;
});

/**
 * Replaces all skill groups with these, in this order. Groups left out are
 * deleted and taken out of every CV.
 */
const saveSkillGroupsEffect = Effect.fn("cvContent.saveSkillGroups")((
  groups: SkillGroupRecord[],
): Effect.Effect<void, DatabaseError | ConfigError, Database> => {
  const ids = groups.map((group) => group.label);

  return dbQuery(async (tx) => {
    await tx.batch([
      tx.delete(skillGroups),
      ...groups.map((group, position) =>
        tx.insert(skillGroups).values({
          id: group.label,
          name: group.name,
          note: group.note,
          title: group.title,
          items: group.items,
          position,
        }),
      ),
      tx.update(cvs).set({
        skills: sql`(select json_group_array(value) from json_each(${cvs.skills}) where value in (select value from json_each(${JSON.stringify(ids)})))`,
        pageFillsBuild: "",
      }),
    ]);
  }, "Failed to save skill groups.");
});

export {
  deleteEntryEffect,
  listEntriesEffect,
  listSkillGroupsEffect,
  loadCvContentEffect,
  loadCvHomeEffect,
  loadPublicSitemapUpdatedAtEffect,
  requireEntryEffect,
  saveEntryEffect,
  saveSkillGroupsEffect,
};
export type { CvHomeExperience, CvHomePersonSummary, CvHomeSummary };
