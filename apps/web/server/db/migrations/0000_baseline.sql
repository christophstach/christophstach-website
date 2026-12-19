CREATE TABLE `applications` (
	`id` text PRIMARY KEY NOT NULL,
	`company` text NOT NULL,
	`job_title` text DEFAULT '' NOT NULL,
	`job_url` text DEFAULT '' NOT NULL,
	`job_description` text DEFAULT '' NOT NULL,
	`location` text DEFAULT '' NOT NULL,
	`workplace` text DEFAULT '' NOT NULL,
	`salary_min` integer,
	`salary_max` integer,
	`salary_currency` text DEFAULT '' NOT NULL,
	`source` text DEFAULT 'other' NOT NULL,
	`status` text DEFAULT 'preparing' NOT NULL,
	`cv_id` text,
	`posting_id` text,
	`applied_on` text DEFAULT '' NOT NULL,
	`next_step` text DEFAULT '' NOT NULL,
	`next_step_on` text DEFAULT '' NOT NULL,
	`contacts` text DEFAULT '[]' NOT NULL,
	`events` text DEFAULT '[]' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`sent` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`cv_id`) REFERENCES `cvs`(`id`) ON UPDATE cascade ON DELETE set null,
	FOREIGN KEY (`posting_id`) REFERENCES `job_postings`(`id`) ON UPDATE cascade ON DELETE set null,
	CONSTRAINT "applications_id_check" CHECK("applications"."id" <> '' and "applications"."id" not glob '*[^a-z0-9-]*' and "applications"."id" not glob '-*' and "applications"."id" not glob '*-' and "applications"."id" not glob '*--*'),
	CONSTRAINT "applications_company_check" CHECK(trim("applications"."company") <> ''),
	CONSTRAINT "applications_workplace_check" CHECK("applications"."workplace" in ('', 'remote', 'hybrid', 'onsite')),
	CONSTRAINT "applications_salary_range_check" CHECK(("applications"."salary_min" is null or "applications"."salary_min" between 0 and 100000000)
        and ("applications"."salary_max" is null or "applications"."salary_max" between 0 and 100000000)
        and ("applications"."salary_min" is null or "applications"."salary_max" is null or "applications"."salary_min" <= "applications"."salary_max")),
	CONSTRAINT "applications_salary_currency_check" CHECK("applications"."salary_currency" in ('', 'EUR', 'USD', 'GBP', 'CHF')),
	CONSTRAINT "applications_source_check" CHECK("applications"."source" in ('portal', 'linkedin', 'recruiter', 'referral', 'direct', 'other')),
	CONSTRAINT "applications_status_check" CHECK("applications"."status" in ('preparing', 'applied')),
	CONSTRAINT "applications_applied_on_check" CHECK("applications"."applied_on" = '' or ("applications"."applied_on" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')),
	CONSTRAINT "applications_next_step_on_check" CHECK("applications"."next_step_on" = '' or ("applications"."next_step_on" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')),
	CONSTRAINT "applications_contacts_check" CHECK(json_type("applications"."contacts") = 'array'),
	CONSTRAINT "applications_events_check" CHECK(json_type("applications"."events") = 'array'),
	CONSTRAINT "applications_sent_check" CHECK("applications"."sent" is null or json_type("applications"."sent") = 'object')
);
--> statement-breakpoint
CREATE INDEX `applications_posting_id_idx` ON `applications` (`posting_id`) WHERE "applications"."posting_id" is not null;--> statement-breakpoint
CREATE INDEX `applications_cv_id_idx` ON `applications` (`cv_id`);--> statement-breakpoint
CREATE TABLE `collectors` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`label` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`secret_hash` text,
	`board` text,
	`last_run_at` integer,
	`last_found` integer DEFAULT 0 NOT NULL,
	`last_added` integer DEFAULT 0 NOT NULL,
	`last_error` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	CONSTRAINT "collectors_active_check" CHECK("collectors"."active" in (0,1)),
	CONSTRAINT "collectors_id_check" CHECK("collectors"."id" <> '' and "collectors"."id" not glob '*[^a-z0-9-]*' and "collectors"."id" not glob '-*' and "collectors"."id" not glob '*-' and "collectors"."id" not glob '*--*'),
	CONSTRAINT "collectors_type_check" CHECK("collectors"."type" in ('linkedin-email', 'ats-board')),
	CONSTRAINT "collectors_label_check" CHECK(trim("collectors"."label") <> ''),
	CONSTRAINT "collectors_secret_hash_check" CHECK("collectors"."secret_hash" is null or (length("collectors"."secret_hash") = 64 and "collectors"."secret_hash" not glob '*[^0-9a-f]*')),
	CONSTRAINT "collectors_board_check" CHECK(("collectors"."type" = 'ats-board') = ("collectors"."board" is not null)
        and ("collectors"."board" is null or json_type("collectors"."board") = 'object')),
	CONSTRAINT "collectors_counts_check" CHECK("collectors"."last_found" >= 0 and "collectors"."last_added" >= 0)
);
--> statement-breakpoint
CREATE TABLE `companies` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`key` text NOT NULL,
	`field` text DEFAULT '' NOT NULL,
	`headquarters` text DEFAULT '' NOT NULL,
	`funding` text DEFAULT '' NOT NULL,
	`website` text DEFAULT '' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`batch` text DEFAULT '' NOT NULL,
	`sources` text DEFAULT '[]' NOT NULL,
	`checked_at` integer,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	CONSTRAINT "companies_id_check" CHECK("companies"."id" <> '' and "companies"."id" not glob '*[^a-z0-9-]*' and "companies"."id" not glob '-*' and "companies"."id" not glob '*-' and "companies"."id" not glob '*--*'),
	CONSTRAINT "companies_name_check" CHECK(trim("companies"."name") <> ''),
	CONSTRAINT "companies_key_check" CHECK(trim("companies"."key") <> ''),
	CONSTRAINT "companies_field_check" CHECK("companies"."field" in ('', 'ai', 'devtools', 'data', 'security', 'fintech', 'health', 'commerce', 'mobility', 'enterprise', 'consumer', 'agency', 'other')),
	CONSTRAINT "companies_headquarters_check" CHECK("companies"."headquarters" = '' or ("companies"."headquarters" glob '[A-Z][A-Z]')),
	CONSTRAINT "companies_funding_check" CHECK("companies"."funding" in ('', 'vc', 'public', 'private', 'subsidiary')),
	CONSTRAINT "companies_website_check" CHECK("companies"."website" = '' or ("companies"."website" glob 'https://?*' or "companies"."website" glob 'http://?*')),
	CONSTRAINT "companies_batch_check" CHECK("companies"."batch" = '' or ("companies"."batch" glob '[A-Z][0-9][0-9]')),
	CONSTRAINT "companies_sources_check" CHECK(json_type("companies"."sources") = 'array')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `companies_key_unique` ON `companies` (`key`);--> statement-breakpoint
CREATE TABLE `cover_letters` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`label` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`recipient` text DEFAULT '' NOT NULL,
	`language` text DEFAULT 'en' NOT NULL,
	`letter_date` text DEFAULT '' NOT NULL,
	`subject` text DEFAULT '' NOT NULL,
	`salutation` text DEFAULT '' NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`closing` text DEFAULT '' NOT NULL,
	`page_fills` text DEFAULT '[]' NOT NULL,
	`page_fills_build` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE cascade ON DELETE cascade,
	CONSTRAINT "cover_letters_pageFills_check" CHECK(json_type("cover_letters"."page_fills") = 'array'),
	CONSTRAINT "cover_letters_id_check" CHECK("cover_letters"."id" <> '' and "cover_letters"."id" not glob '*[^a-z0-9-]*' and "cover_letters"."id" not glob '-*' and "cover_letters"."id" not glob '*-' and "cover_letters"."id" not glob '*--*'),
	CONSTRAINT "cover_letters_label_check" CHECK(trim("cover_letters"."label") <> ''),
	CONSTRAINT "cover_letters_language_check" CHECK("cover_letters"."language" in ('en', 'de')),
	CONSTRAINT "cover_letters_letter_date_check" CHECK("cover_letters"."letter_date" = '' or ("cover_letters"."letter_date" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cover_letters_applicationId_unique` ON `cover_letters` (`application_id`);--> statement-breakpoint
CREATE TABLE `cv_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`section` text NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`title` text NOT NULL,
	`organization` text NOT NULL,
	`location` text DEFAULT '' NOT NULL,
	`from` text NOT NULL,
	`to` text DEFAULT '' NOT NULL,
	`tech` text DEFAULT '[]' NOT NULL,
	`bullets` text DEFAULT '[]' NOT NULL,
	`links` text DEFAULT '[]' NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	CONSTRAINT "cv_entries_tech_check" CHECK(json_type("cv_entries"."tech") = 'array'),
	CONSTRAINT "cv_entries_id_check" CHECK("cv_entries"."id" <> '' and "cv_entries"."id" not glob '*[^a-z0-9-]*' and "cv_entries"."id" not glob '-*' and "cv_entries"."id" not glob '*-' and "cv_entries"."id" not glob '*--*'),
	CONSTRAINT "cv_entries_section_check" CHECK("cv_entries"."section" in ('experience', 'education')),
	CONSTRAINT "cv_entries_title_check" CHECK(trim("cv_entries"."title") <> ''),
	CONSTRAINT "cv_entries_organization_check" CHECK(trim("cv_entries"."organization") <> ''),
	CONSTRAINT "cv_entries_from_check" CHECK("cv_entries"."from" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]' and substr("cv_entries"."from",6) between '01' and '12'),
	CONSTRAINT "cv_entries_to_check" CHECK("cv_entries"."to" = '' or ("cv_entries"."to" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]' and substr("cv_entries"."to",6) between '01' and '12')),
	CONSTRAINT "cv_entries_dates_check" CHECK("cv_entries"."to" = '' or "cv_entries"."to" >= "cv_entries"."from"),
	CONSTRAINT "cv_entries_bullets_check" CHECK(json_type("cv_entries"."bullets") = 'array'),
	CONSTRAINT "cv_entries_links_check" CHECK(json_type("cv_entries"."links") = 'array')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cv_entries_id_section_unique` ON `cv_entries` (`id`,`section`);--> statement-breakpoint
CREATE TABLE `cv_entry_picks` (
	`cv_id` text NOT NULL,
	`section` text NOT NULL,
	`position` integer NOT NULL,
	`entry_id` text NOT NULL,
	`bullets` text NOT NULL,
	PRIMARY KEY(`cv_id`, `section`, `position`),
	FOREIGN KEY (`cv_id`) REFERENCES `cvs`(`id`) ON UPDATE cascade ON DELETE cascade,
	FOREIGN KEY (`entry_id`,`section`) REFERENCES `cv_entries`(`id`,`section`) ON UPDATE cascade ON DELETE cascade,
	CONSTRAINT "cv_entry_picks_bullets_check" CHECK(json_type("cv_entry_picks"."bullets") = 'array'),
	CONSTRAINT "cv_entry_picks_section_check" CHECK("cv_entry_picks"."section" in ('experience', 'education')),
	CONSTRAINT "cv_entry_picks_position_check" CHECK("cv_entry_picks"."position" >= 0)
);
--> statement-breakpoint
CREATE INDEX `cv_entry_picks_entry_section_idx` ON `cv_entry_picks` (`entry_id`,`section`);--> statement-breakpoint
CREATE TABLE `cv_profile` (
	`id` integer PRIMARY KEY DEFAULT 1 NOT NULL,
	`name` text NOT NULL,
	`role` text DEFAULT '' NOT NULL,
	`location` text DEFAULT '' NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`links` text DEFAULT '[]' NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	CONSTRAINT "cv_profile_single_row_check" CHECK("cv_profile"."id" = 1),
	CONSTRAINT "cv_profile_name_check" CHECK(trim("cv_profile"."name") <> ''),
	CONSTRAINT "cv_profile_links_check" CHECK(json_type("cv_profile"."links") = 'array')
);
--> statement-breakpoint
CREATE TABLE `cvs` (
	`id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`role` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`projects` text DEFAULT '[]' NOT NULL,
	`core_technologies` text DEFAULT '[]' NOT NULL,
	`skills` text DEFAULT '[]' NOT NULL,
	`layout` text DEFAULT '{"spacing":"normal","textSize":"normal","margin":"normal"}' NOT NULL,
	`is_primary` integer DEFAULT false NOT NULL,
	`is_website` integer DEFAULT false NOT NULL,
	`page_fills` text DEFAULT '[]' NOT NULL,
	`page_fills_build` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	CONSTRAINT "cvs_core_technologies_check" CHECK(json_type("cvs"."core_technologies") = 'array'),
	CONSTRAINT "cvs_roles_check" CHECK("cvs"."is_primary" in (0,1) and "cvs"."is_website" in (0,1)),
	CONSTRAINT "cvs_projects_check" CHECK(json_type("cvs"."projects") = 'array'),
	CONSTRAINT "cvs_skills_check" CHECK(json_type("cvs"."skills") = 'array'),
	CONSTRAINT "cvs_pageFills_check" CHECK(json_type("cvs"."page_fills") = 'array'),
	CONSTRAINT "cvs_id_check" CHECK("cvs"."id" <> '' and "cvs"."id" not glob '*[^a-z0-9-]*' and "cvs"."id" not glob '-*' and "cvs"."id" not glob '*-' and "cvs"."id" not glob '*--*'),
	CONSTRAINT "cvs_label_check" CHECK(trim("cvs"."label") <> ''),
	CONSTRAINT "cvs_layout_check" CHECK(json_type("cvs"."layout") = 'object')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cvs_one_primary` ON `cvs` (`is_primary`) WHERE "cvs"."is_primary";--> statement-breakpoint
CREATE UNIQUE INDEX `cvs_one_website` ON `cvs` (`is_website`) WHERE "cvs"."is_website";--> statement-breakpoint
CREATE TABLE `job_postings` (
	`id` text PRIMARY KEY NOT NULL,
	`collector_id` text,
	`source` text NOT NULL,
	`external_id` text NOT NULL,
	`url` text NOT NULL,
	`company` text DEFAULT '' NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`location` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`posted_on` text DEFAULT '' NOT NULL,
	`workplace` text DEFAULT '' NOT NULL,
	`salary_min` integer,
	`salary_max` integer,
	`salary_currency` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`raw` text DEFAULT '' NOT NULL,
	`score` integer,
	`score_reasons` text DEFAULT '[]' NOT NULL,
	`score_concerns` text DEFAULT '[]' NOT NULL,
	`score_cv_id` text DEFAULT '' NOT NULL,
	`score_model` text DEFAULT '' NOT NULL,
	`scored_at` integer,
	`ad_text_url` text DEFAULT '' NOT NULL,
	`ad_text_checked_at` integer,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`collector_id`) REFERENCES `collectors`(`id`) ON UPDATE cascade ON DELETE set null,
	CONSTRAINT "job_postings_id_check" CHECK("job_postings"."id" <> '' and "job_postings"."id" not glob '*[^a-z0-9-]*' and "job_postings"."id" not glob '-*' and "job_postings"."id" not glob '*-' and "job_postings"."id" not glob '*--*'),
	CONSTRAINT "job_postings_source_check" CHECK("job_postings"."source" in ('linkedin', 'web', 'greenhouse', 'lever', 'ashby', 'personio')),
	CONSTRAINT "job_postings_external_id_check" CHECK(trim("job_postings"."external_id") <> ''),
	CONSTRAINT "job_postings_url_check" CHECK("job_postings"."url" glob 'https://?*' or "job_postings"."url" glob 'http://?*'),
	CONSTRAINT "job_postings_posted_on_check" CHECK("job_postings"."posted_on" = '' or ("job_postings"."posted_on" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')),
	CONSTRAINT "job_postings_workplace_check" CHECK("job_postings"."workplace" in ('', 'remote', 'hybrid', 'onsite')),
	CONSTRAINT "job_postings_salary_range_check" CHECK(("job_postings"."salary_min" is null or "job_postings"."salary_min" between 0 and 100000000)
        and ("job_postings"."salary_max" is null or "job_postings"."salary_max" between 0 and 100000000)
        and ("job_postings"."salary_min" is null or "job_postings"."salary_max" is null or "job_postings"."salary_min" <= "job_postings"."salary_max")),
	CONSTRAINT "job_postings_salary_currency_check" CHECK("job_postings"."salary_currency" in ('', 'EUR', 'USD', 'GBP', 'CHF')),
	CONSTRAINT "job_postings_status_check" CHECK("job_postings"."status" in ('new', 'favourite', 'dismissed')),
	CONSTRAINT "job_postings_score_check" CHECK(("job_postings"."score" is null and "job_postings"."scored_at" is null)
        or ("job_postings"."score" between 0 and 100 and "job_postings"."scored_at" is not null)),
	CONSTRAINT "job_postings_score_reasons_check" CHECK(json_type("job_postings"."score_reasons") = 'array'),
	CONSTRAINT "job_postings_score_concerns_check" CHECK(json_type("job_postings"."score_concerns") = 'array'),
	CONSTRAINT "job_postings_ad_text_url_check" CHECK("job_postings"."ad_text_url" = '' or ("job_postings"."ad_text_url" glob 'https://?*' or "job_postings"."ad_text_url" glob 'http://?*')),
	CONSTRAINT "job_postings_ad_text_check" CHECK("job_postings"."ad_text_url" = '' or "job_postings"."ad_text_checked_at" is not null)
);
--> statement-breakpoint
CREATE INDEX `job_postings_collector_id_idx` ON `job_postings` (`collector_id`);--> statement-breakpoint
CREATE INDEX `job_postings_status_created_at_idx` ON `job_postings` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `job_postings_scored_at_idx` ON `job_postings` (`scored_at`);--> statement-breakpoint
CREATE INDEX `job_postings_ad_text_checked_at_idx` ON `job_postings` (`ad_text_checked_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `job_postings_source_externalId_unique` ON `job_postings` (`source`,`external_id`);--> statement-breakpoint
CREATE TABLE `job_search` (
	`id` integer PRIMARY KEY DEFAULT 1 NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	CONSTRAINT "job_search_single_row_check" CHECK("job_search"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`tech` text DEFAULT '[]' NOT NULL,
	`url` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	CONSTRAINT "projects_tech_check" CHECK(json_type("projects"."tech") = 'array'),
	CONSTRAINT "projects_id_check" CHECK("projects"."id" <> '' and "projects"."id" not glob '*[^a-z0-9-]*' and "projects"."id" not glob '-*' and "projects"."id" not glob '*-' and "projects"."id" not glob '*--*'),
	CONSTRAINT "projects_title_check" CHECK(trim("projects"."title") <> '')
);
--> statement-breakpoint
CREATE TABLE `skill_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`title` text NOT NULL,
	`items` text DEFAULT '[]' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "skill_groups_items_check" CHECK(json_type("skill_groups"."items") = 'array'),
	CONSTRAINT "skill_groups_id_check" CHECK("skill_groups"."id" glob '[a-z0-9]*' and "skill_groups"."id" not glob '*[^a-z0-9_-]*'),
	CONSTRAINT "skill_groups_title_check" CHECK(trim("skill_groups"."title") <> ''),
	CONSTRAINT "skill_groups_position_check" CHECK("skill_groups"."position" >= 0)
);
