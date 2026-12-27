import {
  check,
  foreignKey,
  index,
  integer,
  sqliteTable,
  primaryKey,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type {
  ApplicationContact,
  ApplicationEvent,
} from "@christophstach/contracts/data/applications";
import type { CvLayout } from "@christophstach/contracts/data/cv-print-layout";
import type { CompanySource } from "@christophstach/contracts/data/companies";
import type { AtsBoard } from "@christophstach/contracts/data/postings";

// Drizzle v1 uses explicit SQL names for camelCase properties.
//
// The schema is strict: what the app checks before it writes, the database
// checks too, so a script, a migration or an edit by hand can't store what
// the app would refuse. Each CHECK is named "<table>_<rule>_check".

// ---------- Values and formats ----------

const SECTIONS = ["experience", "education"] as const;
const COLLECTOR_TYPES = ["linkedin-email", "ats-board"] as const;
const POSTING_SOURCES = ["linkedin", "web", "greenhouse", "lever", "ashby", "personio"] as const;
const WORKPLACES = ["", "remote", "hybrid", "onsite"] as const;
const POSTING_STATUSES = ["new", "favourite", "dismissed"] as const;
const COMPANY_FIELDS = [
  "",
  "ai",
  "devtools",
  "data",
  "security",
  "fintech",
  "health",
  "commerce",
  "mobility",
  "enterprise",
  "consumer",
  "agency",
  "other",
] as const;
const COMPANY_FUNDINGS = ["", "vc", "public", "private", "subsidiary"] as const;
const APPLICATION_SOURCES = [
  "portal",
  "linkedin",
  "recruiter",
  "referral",
  "direct",
  "other",
] as const;
const APPLICATION_STATUSES = ["preparing", "applied"] as const;
const LANGUAGES = ["en", "de"] as const;
const SALARY_CURRENCIES = ["", "EUR", "USD", "GBP", "CHF"] as const;

const BACKGROUND_JOB_KINDS = ["board", "company", "ad-text", "score", "page-check"] as const;
const BACKGROUND_JOB_STATUSES = ["running", "done", "failed", "uncertain"] as const;
/** Why an attempt ended without a result. Codes only: never a message, which may quote content. */
const BACKGROUND_JOB_ERRORS = [
  "",
  "deferred",
  "timeout",
  "rate-limited",
  "quota",
  "upstream",
  "unexpected-answer",
  "render",
  "input",
  "internal",
  "interrupted",
] as const;

const SLUG = "slug";
const KEY = "key";
const ISO_DATE = "[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]";
const ISO_MONTH = "month";
const WEB_ADDRESS = "url";
/** The most a yearly salary may be, as in packages/contracts/src/schemas/fields.ts. */
const SALARY_MAX = 100_000_000;

/** A string as an SQL literal. */
function literal(value: string): SQL {
  return sql.raw(`'${value.replaceAll("'", "''")}'`);
}

/** The column holds one of these values. */
function oneOf(name: string, column: AnySQLiteColumn, values: readonly string[]) {
  return check(name, sql`${column} in (${sql.join(values.map(literal), sql`, `)})`);
}

function formatCheck(column: AnySQLiteColumn, pattern: string): SQL {
  switch (pattern) {
    case SLUG:
      return sql`${column} <> '' and ${column} not glob '*[^a-z0-9-]*' and ${column} not glob '-*' and ${column} not glob '*-' and ${column} not glob '*--*'`;
    case KEY:
      return sql`${column} glob '[a-z0-9]*' and ${column} not glob '*[^a-z0-9_-]*'`;
    case ISO_MONTH:
      return sql`${column} glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]' and substr(${column},6) between '01' and '12'`;
    case WEB_ADDRESS:
      return sql`${column} glob 'https://?*' or ${column} glob 'http://?*'`;
    default:
      return sql`${column} glob ${literal(pattern)}`;
  }
}
function matches(name: string, column: AnySQLiteColumn, pattern: string) {
  return check(name, formatCheck(column, pattern));
}
function emptyOr(name: string, column: AnySQLiteColumn, pattern: string) {
  return check(name, sql`${column} = '' or (${formatCheck(column, pattern)})`);
}
/** The column holds more than whitespace. */
function filled(name: string, column: AnySQLiteColumn) {
  return check(name, sql`trim(${column}) <> ''`);
}

/** The JSON column holds an array. */
function jsonArray(name: string, column: AnySQLiteColumn) {
  return check(name, sql`json_type(${column}) = 'array'`);
}

/** A yearly salary range: not negative, not too large, in order, in a known currency. */
function salaryChecks(
  table: string,
  columns: {
    salaryMin: AnySQLiteColumn;
    salaryMax: AnySQLiteColumn;
    salaryCurrency: AnySQLiteColumn;
  },
) {
  const { salaryMin, salaryMax, salaryCurrency } = columns;

  return [
    check(
      `${table}_salary_range_check`,
      sql`(${salaryMin} is null or ${salaryMin} between 0 and ${sql.raw(String(SALARY_MAX))})
        and (${salaryMax} is null or ${salaryMax} between 0 and ${sql.raw(String(SALARY_MAX))})
        and (${salaryMin} is null or ${salaryMax} is null or ${salaryMin} <= ${salaryMax})`,
    ),
    oneOf(`${table}_salary_currency_check`, salaryCurrency, SALARY_CURRENCIES),
  ];
}

// ---------- Tables ----------

/** A printed CV, edited in the admin. Its entries are cvEntryPicks. */
const cvs = sqliteTable(
  "cvs",
  {
    /** URL slug, e.g. /admin/cv-print/frontend. */
    id: text().primaryKey().notNull(),
    label: text().notNull(),
    /** Admin only: what it is for. Never printed or shown on the site. */
    note: text().notNull().default(""),
    role: text().notNull(),
    /** Empty prints no summary line. */
    summary: text().notNull().default(""),
    /** Project ids, in display order; /curriculum shows the website CV's. */
    projects: text({ mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    /** Printed under the summary, in this order; empty prints none. */
    coreTechnologies: text("core_technologies", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    /** skill_groups ids, in print order; empty prints no skills. */
    skills: text({ mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    /** Spacing, text size and page margin of its PDF; see CV_LAYOUT_STEPS. */
    layout: text({ mode: "json" })
      .$type<CvLayout>()
      .notNull()
      .default(sql`'{"spacing":"normal","textSize":"normal","margin":"normal"}'`),
    /** The public CV behind /cv-print and /christoph-stach-cv.pdf; one at a time. */
    isPrimary: integer("is_primary", { mode: "boolean" }).notNull().default(false),
    /** The CV /curriculum shows, usually with every bullet; one at a time. */
    isWebsite: integer("is_website", { mode: "boolean" }).notNull().default(false),
    /**
     * How full each page of its PDF was at the last check in the admin, 0 to 1;
     * empty until checked, and cleared when the CV is saved.
     */
    pageFills: text("page_fills", { mode: "json" })
      .$type<number[]>()
      .notNull()
      .default(sql`'[]'`),
    /**
     * The build (WEB_BUILD_ID, infra/src/alchemy.run.ts) that made pageFills. A deploy can change the
     * layout, so a check from another build counts as not checked.
     */
    pageFillsBuild: text("page_fills_build").notNull().default(""),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (table) => [
    jsonArray("cvs_core_technologies_check", table.coreTechnologies),
    check("cvs_roles_check", sql`${table.isPrimary} in (0,1) and ${table.isWebsite} in (0,1)`),
    jsonArray("cvs_projects_check", table.projects),
    jsonArray("cvs_skills_check", table.skills),
    jsonArray("cvs_pageFills_check", table.pageFills),
    matches("cvs_id_check", table.id, SLUG),
    filled("cvs_label_check", table.label),
    check("cvs_layout_check", sql`json_type(${table.layout}) = 'object'`),
    // One primary and one website CV at most: a second one is refused.
    uniqueIndex("cvs_one_primary")
      .on(table.isPrimary)
      .where(sql`${table.isPrimary}`),
    uniqueIndex("cvs_one_website")
      .on(table.isWebsite)
      .where(sql`${table.isWebsite}`),
  ],
);

/**
 * A timeline entry, a job or a degree, that CVs pick from. Its id and
 * section are fixed once created: CVs refer to the id.
 */
const cvEntries = sqliteTable(
  "cv_entries",
  {
    /** Stable id, e.g. "mbition"; also the URL slug in the admin. */
    id: text().primaryKey().notNull(),
    section: text({ enum: SECTIONS }).notNull(),
    /** Admin only: how the admin lists it. Never printed or shown on the site. */
    name: text().notNull().default(""),
    /** Admin only: what it is for. Never printed or shown on the site. */
    note: text().notNull().default(""),
    title: text().notNull(),
    organization: text().notNull(),
    /** Empty shows none. */
    location: text().notNull().default(""),
    /** ISO month, e.g. "2023-10". */
    from: text().notNull(),
    /** ISO month; empty means ongoing. */
    to: text().notNull().default(""),
    tech: text({ mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    /** In display order; CVs pick them by id. */
    bullets: text({ mode: "json" })
      .$type<{ id: string; text: string }[]>()
      .notNull()
      .default(sql`'[]'`),
    links: text({ mode: "json" })
      .$type<{ text: string; href: string }[]>()
      .notNull()
      .default(sql`'[]'`),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (table) => [
    // What cv_entry_picks refers to: an entry and its section.
    uniqueIndex("cv_entries_id_section_unique").on(table.id, table.section),
    jsonArray("cv_entries_tech_check", table.tech),
    matches("cv_entries_id_check", table.id, SLUG),
    oneOf("cv_entries_section_check", table.section, SECTIONS),
    filled("cv_entries_title_check", table.title),
    filled("cv_entries_organization_check", table.organization),
    matches("cv_entries_from_check", table.from, ISO_MONTH),
    emptyOr("cv_entries_to_check", table.to, ISO_MONTH),
    check("cv_entries_dates_check", sql`${table.to} = '' or ${table.to} >= ${table.from}`),
    jsonArray("cv_entries_bullets_check", table.bullets),
    jsonArray("cv_entries_links_check", table.links),
  ],
);

/** One timeline entry of a CV, with the bullets it prints, in order. */
const cvEntryPicks = sqliteTable(
  "cv_entry_picks",
  {
    cvId: text("cv_id")
      .notNull()
      .references(() => cvs.id, { onDelete: "cascade", onUpdate: "cascade" }),
    section: text({ enum: SECTIONS }).notNull(),
    position: integer().notNull(),
    /** A cv_entries id, of an entry in the same section. */
    entryId: text("entry_id").notNull(),
    /** Bullet ids of that entry, in print order. */
    bullets: text({ mode: "json" }).$type<string[]>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.cvId, table.section, table.position] }),
    // Deleting an entry takes it out of every CV.
    foreignKey({
      name: "cv_entry_picks_entry_fk",
      columns: [table.entryId, table.section],
      foreignColumns: [cvEntries.id, cvEntries.section],
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
    jsonArray("cv_entry_picks_bullets_check", table.bullets),
    oneOf("cv_entry_picks_section_check", table.section, SECTIONS),
    check("cv_entry_picks_position_check", sql`${table.position} >= 0`),
    index("cv_entry_picks_entry_section_idx").on(table.entryId, table.section),
  ],
);

/** A group of skills; the home page shows all, CVs pick which they print. */
const skillGroups = sqliteTable(
  "skill_groups",
  {
    /** Terminal-style label used on the site, e.g. "frontend"; CVs refer to it. */
    id: text().primaryKey().notNull(),
    /** Admin only: how the admin lists it. Never printed or shown on the site. */
    name: text().notNull().default(""),
    /** Admin only: what it is for. Never printed or shown on the site. */
    note: text().notNull().default(""),
    /** Prose heading used in the PDF. */
    title: text().notNull(),
    items: text({ mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    position: integer().notNull().default(0),
  },
  (table) => [
    jsonArray("skill_groups_items_check", table.items),
    matches("skill_groups_id_check", table.id, KEY),
    filled("skill_groups_title_check", table.title),
    check("skill_groups_position_check", sql`${table.position} >= 0`),
  ],
);

/** The CV's header: who it is about and how to reach them. A single row, id 1. */
const cvProfile = sqliteTable(
  "cv_profile",
  {
    id: integer().primaryKey().notNull().default(1),
    name: text().notNull(),
    /** Not printed: each CV has its own role line. */
    role: text().notNull().default(""),
    location: text().notNull().default(""),
    email: text().notNull().default(""),
    phone: text().notNull().default(""),
    links: text({ mode: "json" })
      .$type<{ label: string; href: string }[]>()
      .notNull()
      .default(sql`'[]'`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (table) => [
    check("cv_profile_single_row_check", sql`${table.id} = 1`),
    filled("cv_profile_name_check", table.name),
    jsonArray("cv_profile_links_check", table.links),
  ],
);

/** A project shown on /curriculum when the website CV picks it. */
const projects = sqliteTable(
  "projects",
  {
    /** URL slug, e.g. /admin/projects/ai-agent-platform. */
    id: text().primaryKey().notNull(),
    /** Admin only: how the admin lists it. Never printed or shown on the site. */
    name: text().notNull().default(""),
    /** Admin only: what it is for. Never printed or shown on the site. */
    note: text().notNull().default(""),
    title: text().notNull(),
    /** Public: /curriculum shows it. */
    description: text().notNull(),
    tech: text({ mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    /** Optional link to the project; empty shows none. */
    url: text().notNull().default(""),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (table) => [
    jsonArray("projects_tech_check", table.tech),
    matches("projects_id_check", table.id, SLUG),
    filled("projects_title_check", table.title),
  ],
);

/**
 * A source of job postings, private to the admin: one that sends them (the
 * LinkedIn job alert mails a script in Gmail forwards) or one the admin reads
 * itself (a company's job board). What each type understands is its module
 * in src/collectors/.
 */
const collectors = sqliteTable(
  "collectors",
  {
    /** URL slug, e.g. /admin/collectors/linkedin-alerts and /api/collectors/linkedin-alerts. */
    id: text().primaryKey().notNull(),
    type: text({ enum: COLLECTOR_TYPES }).notNull(),
    label: text().notNull(),
    /** A paused collector refuses what is sent to it, and isn't run. */
    active: integer({ mode: "boolean" }).notNull().default(true),
    /**
     * SHA-256 (hex) of the secret it is sent with; the secret itself is shown
     * once. Null for a collector the admin runs itself: nothing sends to it.
     */
    secretHash: text("secret_hash"),
    /** The job board an "ats-board" collector reads; null for the others. */
    board: text({ mode: "json" }).$type<AtsBoard>(),
    /** The last time something was sent to it or it ran, and what came of it. */
    lastRunAt: integer("last_run_at", { mode: "timestamp_ms" }),
    lastFound: integer("last_found").notNull().default(0),
    lastAdded: integer("last_added").notNull().default(0),
    /** Why the last run failed; empty if it didn't. */
    lastError: text("last_error").notNull().default(""),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (table) => [
    check("collectors_active_check", sql`${table.active} in (0,1)`),
    matches("collectors_id_check", table.id, SLUG),
    oneOf("collectors_type_check", table.type, COLLECTOR_TYPES),
    filled("collectors_label_check", table.label),
    check(
      "collectors_secret_hash_check",
      sql`${table.secretHash} is null or (length(${table.secretHash}) = 64 and ${table.secretHash} not glob '*[^0-9a-f]*')`,
    ),
    // A board is what a pulled collector reads; a pushed one has none.
    check(
      "collectors_board_check",
      sql`(${table.type} = 'ats-board') = (${table.board} is not null)
        and (${table.board} is null or json_type(${table.board}) = 'object')`,
    ),
    check("collectors_counts_check", sql`${table.lastFound} >= 0 and ${table.lastAdded} >= 0`),
  ],
);

/**
 * A job ad found by a collector or added by URL: the admin's inbox, private.
 * One per ad: a source's id for it is unique.
 */
const jobPostings = sqliteTable(
  "job_postings",
  {
    /** URL slug, e.g. /admin/postings/linkedin-4012345678. */
    id: text().primaryKey().notNull(),
    /** The collector that found it; null if added by hand. */
    collectorId: text("collector_id").references(() => collectors.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    /** Where the ad is posted. */
    source: text({ enum: POSTING_SOURCES }).notNull(),
    /** The source's id for it: LinkedIn's job id, the page's URL, or "<board>:<job id>". */
    externalId: text("external_id").notNull(),
    url: text().notNull(),
    company: text().notNull().default(""),
    title: text().notNull().default(""),
    location: text().notNull().default(""),
    /** Plain text; empty where the source has none (LinkedIn's mails). */
    description: text().notNull().default(""),
    /** ISO date; empty if the source doesn't say. */
    postedOn: text("posted_on").notNull().default(""),
    /** Where the work is done; empty if the source doesn't say. */
    workplace: text({ enum: WORKPLACES }).notNull().default(""),
    /** The salary range per year, in whole units of its currency; null if not stated. */
    salaryMin: integer("salary_min"),
    salaryMax: integer("salary_max"),
    /** ISO 4217 code, e.g. EUR; empty if no salary is stated. */
    salaryCurrency: text("salary_currency").notNull().default(""),
    status: text({ enum: POSTING_STATUSES }).notNull().default("new"),
    /** What it was read from (a mail's text, a page's JSON-LD), to read again later. */
    raw: text().notNull().default(""),
    /** How well the job fits, 0–100, from the scoring model; null until scored. */
    score: integer(),
    /** Why it fits, and what speaks against it: short lines from the model. */
    scoreReasons: text("score_reasons", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    scoreConcerns: text("score_concerns", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    /** The CV the model would send; empty if none fits better than another. */
    scoreCvId: text("score_cv_id").notNull().default(""),
    /** The model that scored it, e.g. "reflection/beam-free", and when. */
    scoreModel: text("score_model").notNull().default(""),
    scoredAt: integer("scored_at", { mode: "timestamp_ms" }),
    /**
     * The same job on the company's own board, whose text filled an empty
     * description (LinkedIn's mails carry none); empty if none was found.
     */
    adTextUrl: text("ad_text_url").notNull().default(""),
    /** When the company's boards were searched for the ad's text; null until then. */
    adTextCheckedAt: integer("ad_text_checked_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (table) => [
    uniqueIndex("job_postings_source_externalId_unique").on(table.source, table.externalId),
    matches("job_postings_id_check", table.id, SLUG),
    oneOf("job_postings_source_check", table.source, POSTING_SOURCES),
    filled("job_postings_external_id_check", table.externalId),
    matches("job_postings_url_check", table.url, WEB_ADDRESS),
    emptyOr("job_postings_posted_on_check", table.postedOn, ISO_DATE),
    oneOf("job_postings_workplace_check", table.workplace, WORKPLACES),
    ...salaryChecks("job_postings", table),
    oneOf("job_postings_status_check", table.status, POSTING_STATUSES),
    // A score is all or nothing: the number, when and by which model.
    check(
      "job_postings_score_check",
      sql`(${table.score} is null and ${table.scoredAt} is null)
        or (${table.score} between 0 and 100 and ${table.scoredAt} is not null)`,
    ),
    jsonArray("job_postings_score_reasons_check", table.scoreReasons),
    jsonArray("job_postings_score_concerns_check", table.scoreConcerns),
    emptyOr("job_postings_ad_text_url_check", table.adTextUrl, WEB_ADDRESS),
    // A borrowed ad text was found by a search.
    check(
      "job_postings_ad_text_check",
      sql`${table.adTextUrl} = '' or ${table.adTextCheckedAt} is not null`,
    ),
    index("job_postings_collector_id_idx").on(table.collectorId),
    index("job_postings_status_created_at_idx").on(table.status, table.createdAt),
    index("job_postings_scored_at_idx").on(table.scoredAt),
    index("job_postings_ad_text_checked_at_idx").on(table.adTextCheckedAt),
  ],
);

/**
 * What the job search is after, in your own words: places, salary, roles,
 * companies. One row, private to the admin; the scoring model reads it with
 * the CV content.
 */
const jobSearch = sqliteTable(
  "job_search",
  {
    id: integer().primaryKey().notNull().default(1),
    notes: text().notNull().default(""),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (table) => [check("job_search_single_row_check", sql`${table.id} = 1`)],
);

/**
 * A company the postings come from, described once for all of them. Postings
 * find theirs by name: `key` is the name without legal form or punctuation.
 */
const companies = sqliteTable(
  "companies",
  {
    /** URL slug, e.g. /admin/companies/example-labs. */
    id: text().primaryKey().notNull(),
    name: text().notNull(),
    /** companyKey(name): how postings match it. */
    key: text().notNull(),
    field: text({ enum: COMPANY_FIELDS }).notNull().default(""),
    /** ISO 3166 country code; empty if unknown. */
    headquarters: text().notNull().default(""),
    funding: text({ enum: COMPANY_FUNDINGS }).notNull().default(""),
    website: text().notNull().default(""),
    note: text().notNull().default(""),
    /** Its Y Combinator batch, e.g. "W25"; empty if none. Found, not typed. */
    batch: text().notNull().default(""),
    /** Where the facts were found: the YC list, Wikidata, its ads. */
    sources: text({ mode: "json" })
      .$type<CompanySource[]>()
      .notNull()
      .default(sql`'[]'`),
    /** When the free sources were last asked; null until the first time. */
    checkedAt: integer("checked_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (table) => [
    uniqueIndex("companies_key_unique").on(table.key),
    matches("companies_id_check", table.id, SLUG),
    filled("companies_name_check", table.name),
    filled("companies_key_check", table.key),
    oneOf("companies_field_check", table.field, COMPANY_FIELDS),
    emptyOr("companies_headquarters_check", table.headquarters, "[A-Z][A-Z]"),
    oneOf("companies_funding_check", table.funding, COMPANY_FUNDINGS),
    emptyOr("companies_website_check", table.website, WEB_ADDRESS),
    emptyOr("companies_batch_check", table.batch, "[A-Z][0-9][0-9]"),
    jsonArray("companies_sources_check", table.sources),
  ],
);

/** One job applied for, or about to be, private to the admin. */
const applications = sqliteTable(
  "applications",
  {
    /** URL slug, e.g. /admin/applications/acme-frontend. */
    id: text().primaryKey().notNull(),
    company: text().notNull(),
    jobTitle: text("job_title").notNull().default(""),
    jobUrl: text("job_url").notNull().default(""),
    /** The ad, kept to write against, also after it goes offline. */
    jobDescription: text("job_description").notNull().default(""),
    /** Where the job is: a city, remote or hybrid. */
    location: text().notNull().default(""),
    /** Where the work is done; empty if not stated. */
    workplace: text({ enum: WORKPLACES }).notNull().default(""),
    /** The salary range per year, in whole units of its currency; null if not stated. */
    salaryMin: integer("salary_min"),
    salaryMax: integer("salary_max"),
    /** ISO 4217 code, e.g. EUR; empty if no salary is stated. */
    salaryCurrency: text("salary_currency").notNull().default(""),
    source: text({ enum: APPLICATION_SOURCES }).notNull().default("other"),
    /** Whether it went out; what happened after goes into the history. */
    status: text({ enum: APPLICATION_STATUSES }).notNull().default("preparing"),
    /** The CV sent with it. */
    cvId: text("cv_id").references(() => cvs.id, { onDelete: "set null", onUpdate: "cascade" }),
    /** The posting it was created from; its job fields were copied from it. */
    postingId: text("posting_id").references(() => jobPostings.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    /** ISO date; empty until it is sent. */
    appliedOn: text("applied_on").notNull().default(""),
    /** What to do next, and by when (ISO date); both may be empty. */
    nextStep: text("next_step").notNull().default(""),
    nextStepOn: text("next_step_on").notNull().default(""),
    contacts: text({ mode: "json" })
      .$type<ApplicationContact[]>()
      .notNull()
      .default(sql`'[]'`),
    /** The history, oldest first. */
    events: text({ mode: "json" })
      .$type<ApplicationEvent[]>()
      .notNull()
      .default(sql`'[]'`),
    note: text().notNull().default(""),
    /**
     * The CV and cover letters as they printed when it was marked as sent
     * (SentCopy, src/data/sent-copy.ts); null until then. Parsed when read.
     */
    sent: text({ mode: "json" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (table) => [
    matches("applications_id_check", table.id, SLUG),
    filled("applications_company_check", table.company),
    oneOf("applications_workplace_check", table.workplace, WORKPLACES),
    ...salaryChecks("applications", table),
    oneOf("applications_source_check", table.source, APPLICATION_SOURCES),
    oneOf("applications_status_check", table.status, APPLICATION_STATUSES),
    emptyOr("applications_applied_on_check", table.appliedOn, ISO_DATE),
    emptyOr("applications_next_step_on_check", table.nextStepOn, ISO_DATE),
    jsonArray("applications_contacts_check", table.contacts),
    jsonArray("applications_events_check", table.events),
    check(
      "applications_sent_check",
      sql`${table.sent} is null or json_type(${table.sent}) = 'object'`,
    ),
    index("applications_posting_id_idx")
      .on(table.postingId)
      .where(sql`${table.postingId} is not null`),
    index("applications_cv_id_idx").on(table.cvId),
  ],
);

/**
 * A cover letter for one application, private to the admin. Name and contact
 * details come from cv_profile.
 */
const coverLetters = sqliteTable(
  "cover_letters",
  {
    /** URL slug, e.g. /admin/cover-letters/acme-frontend. */
    id: text().primaryKey().notNull(),
    /**
     * The application it belongs to, which has at most this one letter: its job
     * and its CV, whose role prints under the name. Deleting the application
     * deletes the letter.
     */
    applicationId: text("application_id")
      .notNull()

      .references(() => applications.id, { onDelete: "cascade", onUpdate: "cascade" }),
    /** Admin only: how the admin lists it. Never printed. */
    label: text().notNull(),
    /** Admin only: what it is for. Never printed. */
    note: text().notNull().default(""),
    /** Printed above the date when set: a person, an address, one item per line. */
    recipient: text().notNull().default(""),
    /** Sets the date format and the default wording. */
    language: text({ enum: LANGUAGES }).notNull().default("en"),
    /** ISO date, e.g. "2026-11-02"; empty prints none. */
    letterDate: text("letter_date").notNull().default(""),
    subject: text().notNull().default(""),
    salutation: text().notNull().default(""),
    /** Plain text; a blank line starts a new paragraph. */
    body: text().notNull().default(""),
    closing: text().notNull().default(""),
    /** How full each page of its PDF was at the last check, 0 to 1. */
    pageFills: text("page_fills", { mode: "json" })
      .$type<number[]>()
      .notNull()
      .default(sql`'[]'`),
    /** The build that made pageFills; a check from another build counts as none. */
    pageFillsBuild: text("page_fills_build").notNull().default(""),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (table) => [
    uniqueIndex("cover_letters_applicationId_unique").on(table.applicationId),
    jsonArray("cover_letters_pageFills_check", table.pageFills),
    matches("cover_letters_id_check", table.id, SLUG),
    filled("cover_letters_label_check", table.label),
    oneOf("cover_letters_language_check", table.language, LANGUAGES),
    emptyOr("cover_letters_letter_date_check", table.letterDate, ISO_DATE),
  ],
);

/**
 * The ledger of background work: who does a piece of it now, and how the last
 * attempt ended. One row per kind, entity and input revision, so triggers that
 * pick the same work share its row; see src/background-jobs.ts.
 */
const backgroundJobs = sqliteTable(
  "background_jobs",
  {
    kind: text({ enum: BACKGROUND_JOB_KINDS }).notNull(),
    /** What it is about: a collector, company or posting id, or "cv/<id>", "letter/<id>". */
    entity: text().notNull(),
    /** SHA-256 (hex) of the input it works on. */
    revision: text().notNull(),
    /** The attempt that holds it; a write needs its attempt to still be the owner. */
    owner: text().notNull(),
    status: text({ enum: BACKGROUND_JOB_STATUSES }).notNull(),
    /** Whether an attempt that vanished may have had an effect outside that can't be undone. */
    unsafe: integer({ mode: "boolean" }).notNull(),
    attempts: integer().notNull(),
    error: text({ enum: BACKGROUND_JOB_ERRORS }).notNull().default(""),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    /** While running: when another attempt may take over. */
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
    /** After a failure: when it may be tried again. */
    nextAt: integer("next_at", { mode: "timestamp_ms" }),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    primaryKey({ columns: [table.kind, table.entity, table.revision] }),
    oneOf("background_jobs_kind_check", table.kind, BACKGROUND_JOB_KINDS),
    filled("background_jobs_entity_check", table.entity),
    check(
      "background_jobs_revision_check",
      sql`length(${table.revision}) = 64 and ${table.revision} not glob '*[^0-9a-f]*'`,
    ),
    filled("background_jobs_owner_check", table.owner),
    oneOf("background_jobs_status_check", table.status, BACKGROUND_JOB_STATUSES),
    check("background_jobs_unsafe_check", sql`${table.unsafe} in (0,1)`),
    check("background_jobs_attempts_check", sql`${table.attempts} >= 0`),
    oneOf("background_jobs_error_check", table.error, BACKGROUND_JOB_ERRORS),
    // Each status has its own dates, and only an attempt without a result has an error.
    check(
      "background_jobs_state_check",
      sql`(${table.status} = 'running') = (${table.expiresAt} is not null)
        and (${table.status} = 'running') = (${table.finishedAt} is null)
        and (${table.status} = 'failed') = (${table.nextAt} is not null)
        and (${table.status} in ('failed', 'uncertain')) = (${table.error} <> '')`,
    ),
    index("background_jobs_owner_idx").on(table.owner),
  ],
);

const authUsers = sqliteTable(
  "user",
  {
    id: text().primaryKey().notNull(),
    name: text().notNull(),
    email: text().notNull(),
    emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
    image: text(),
    // Unused since sign-in moved to Google; kept so the release before it can still be rolled back to.
    githubId: integer("github_id"),
    githubLogin: text("github_login"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (table) => [uniqueIndex("user_email_unique").on(table.email)],
);

const authSessions = sqliteTable(
  "session",
  {
    id: text().primaryKey().notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    token: text().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
  },
  (table) => [
    uniqueIndex("session_token_unique").on(table.token),
    index("session_user_id_idx").on(table.userId),
  ],
);

const authAccounts = sqliteTable(
  "account",
  {
    id: text().primaryKey().notNull(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text(),
    password: text(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

const authVerifications = sqliteTable(
  "verification",
  {
    id: text().primaryKey().notNull(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export {
  applications,
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
  backgroundJobs,
  collectors,
  companies,
  coverLetters,
  cvEntries,
  cvProfile,
  cvEntryPicks,
  cvs,
  jobPostings,
  jobSearch,
  projects,
  skillGroups,
};
