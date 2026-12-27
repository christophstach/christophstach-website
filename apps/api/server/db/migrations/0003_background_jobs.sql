CREATE TABLE `background_jobs` (
	`kind` text NOT NULL,
	`entity` text NOT NULL,
	`revision` text NOT NULL,
	`owner` text NOT NULL,
	`status` text NOT NULL,
	`unsafe` integer NOT NULL,
	`attempts` integer NOT NULL,
	`error` text DEFAULT '' NOT NULL,
	`started_at` integer NOT NULL,
	`expires_at` integer,
	`next_at` integer,
	`finished_at` integer,
	CONSTRAINT `background_jobs_pk` PRIMARY KEY(`kind`, `entity`, `revision`),
	CONSTRAINT "background_jobs_kind_check" CHECK("kind" in ('board', 'company', 'ad-text', 'score', 'page-check')),
	CONSTRAINT "background_jobs_entity_check" CHECK(trim("entity") <> ''),
	CONSTRAINT "background_jobs_revision_check" CHECK(length("revision") = 64 and "revision" not glob '*[^0-9a-f]*'),
	CONSTRAINT "background_jobs_owner_check" CHECK(trim("owner") <> ''),
	CONSTRAINT "background_jobs_status_check" CHECK("status" in ('running', 'done', 'failed', 'uncertain')),
	CONSTRAINT "background_jobs_unsafe_check" CHECK("unsafe" in (0,1)),
	CONSTRAINT "background_jobs_attempts_check" CHECK("attempts" >= 0),
	CONSTRAINT "background_jobs_error_check" CHECK("error" in ('', 'deferred', 'timeout', 'rate-limited', 'quota', 'upstream', 'unexpected-answer', 'render', 'input', 'internal', 'interrupted')),
	CONSTRAINT "background_jobs_state_check" CHECK(("status" = 'running') = ("expires_at" is not null)
        and ("status" = 'running') = ("finished_at" is null)
        and ("status" = 'failed') = ("next_at" is not null)
        and ("status" in ('failed', 'uncertain')) = ("error" <> ''))
);
--> statement-breakpoint
CREATE INDEX `background_jobs_owner_idx` ON `background_jobs` (`owner`);