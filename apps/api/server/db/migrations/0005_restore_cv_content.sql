-- Restores the CV as printed on 2026-11-03, after its later edits were lost on the way to D1.
-- The Speech Platform becomes a job of its own; a bullet the printed CV lacks stays stored, unpicked.
INSERT INTO `cv_entries` (`id`, `section`, `name`, `title`, `organization`, `location`, `from`, `to`, `tech`, `bullets`, `links`) VALUES
	('mbition', 'experience', 'MBition: AI Agent Platform', 'Senior Software Engineer – AI Agent Platform', 'MBition GmbH (Mercedes-Benz)', 'Berlin', '2026-01', '', '["Python","FastAPI","LLM Agents","Model Context Protocol (MCP)","Agent-to-Agent Protocol (A2A)","OpenTelemetry","Langfuse","Kubernetes","GitLab CI"]', '[{"id":"agent-platform","text":"Own the Python platform on which multiple Mercedes-Benz teams build and run their LLM agents on Kubernetes, providing the shared FastAPI service, base classes, and CI/CD"},{"id":"production-deployments","text":"Own production deployments of the platform''s service, the cloud backend for the in-car voice assistant serving several million Mercedes-Benz vehicles"},{"id":"async-memory","text":"Cut the platform''s memory use by 50%, from 4 GB to 2 GB per Kubernetes pod, by re-architecting it from synchronous to fully asynchronous Python, removing the need for multiple worker processes"},{"id":"ci-gitlab","text":"Cut deployment from a ~2-hour manual process to an automated 15 minutes and halved pipeline runtime by rebuilding the CI/CD pipelines and merging the platform''s two repositories into one on Mercedes-Benz''s GitLab"},{"id":"review-pods","text":"Gave every merge request its own Kubernetes pod, so the platform''s ~30 active contributors can validate their changes"},{"id":"type-safety","text":"Fixed ~5,000 pre-existing type errors and made the codebase unit-testable by decoupling it with dependency injection and enforcing quality gates in CI (Ruff linting, static type checking, and a pytest suite)"},{"id":"observability","text":"Migrated observability from the Datadog SDK to OpenTelemetry, sending traces to Datadog, Langfuse (LLM observability) and the analytics team''s Event Hub"},{"id":"a2a-sdk","text":"Fixed a bug causing memory leaks in the official open-source [Agent2Agent (A2A) Python SDK](https://github.com/a2aproject/a2a-python)"},{"id":"ai-dev","text":"Led AI-assisted development across the team: authored the AGENTS.md instruction set and reusable agent skills, and set up a team wiki in the Open Knowledge Format (OKF) to make organizational knowledge agent-consumable"}]', '[]'),
	('mbition-speech', 'experience', 'MBition: Speech Platform', 'Senior Full-Stack Engineer – Speech Platform', 'MBition GmbH (Mercedes-Benz)', 'Berlin', '2023-10', '2025-12', '["TypeScript","Vue","Nuxt","TanStack Query","Reka UI","NestJS","Tailwind CSS","PostgreSQL","MongoDB","WebSockets","pnpm"]', '[{"id":"code-quality","text":"Owned code quality on the platform, enforcing best practices across the team, including strict typing in CI"},{"id":"server-state","text":"Owned the modernization of server state management, migrating it completely to TanStack Query"},{"id":"no-code-platform","text":"Built a no-code platform for configuring and deploying Mercedes-Benz speech applications, shipping features end-to-end in Vue and Nuxt with strict TypeScript, zod-validated REST contracts, and realtime updates over WebSockets"},{"id":"monorepo","text":"Cut build times by ~50% by consolidating multiple products into a pnpm monorepo, sharing types end-to-end and enforcing them in CI"},{"id":"datatable","text":"Replaced tables hand-built per screen with one fully typed Vue datatable behind 10 list screens, with server-side pagination, sorting, and configurable filters that compile into a single database query"},{"id":"ui-components","text":"Built the platform''s reusable form and UI components on the headless library Reka UI"},{"id":"rbac","text":"Built a Role-Based Access Control (RBAC) system with CASL.js, enforcing one permission definition across both the Nuxt UI and the NestJS API"}]', '[]'),
	('dericon', 'experience', 'DERICON GmbH', 'Frontend Engineer (part-time, alongside B.Sc. and M.Sc.)', 'DERICON GmbH', 'Berlin & Frankfurt', '2016-12', '2023-10', '["React","Remix","TypeScript","Angular","NgRx","RxJS"]', '[{"id":"workflow-builder","text":"Built and owned a graph-based no-code workflow builder (React/Remix) that let non-technical users model and deploy workflows independently"},{"id":"angular","text":"Built features for the Angular frontend of DERIFIN WMS, DERICON''s main product, managing application state with NgRx and RxJS"},{"id":"integrations","text":"Built middleware and UI integrations to bridge legacy systems with modern REST APIs, simplifying data flows and de-risking migrations"}]', '[]'),
	('slh', 'experience', 'SLH GmbH', 'Full Stack Developer', 'SLH GmbH', 'Schüttorf', '2011-09', '2014-09', '["PHP","C#","ASP.NET MVC","JavaScript","ExtJS","jQuery","Bootstrap","MySQL"]', '[{"id":"php-modernization","text":"Modernized a legacy frameset-based PHP application into a modular frontend/backend architecture, rebuilding the UI with ExtJS on a clean PHP backend"},{"id":"stakeholders","text":"Collaborated with stakeholders to prioritize requirements, deliver new features, and resolve defects quickly"}]', '[]'),
	('msc', 'education', 'M.Sc. Applied Computer Science', 'M.Sc. Applied Computer Science', 'HTW Berlin', '', '2019-10', '2023-09', '[]', '[{"id":"specialisations","text":"Specialization: Health Computing"},{"id":"thesis","text":"Thesis: Explorative Analysis of Data from Nanopore-Based DNA Sequencing to Identify Dilution Effects (ML-based prediction of SARS-CoV-2 dilution from MinION data)"},{"id":"research","text":"Research: real-time analysis pipeline and variant caller for Oxford Nanopore MinION data (SARS-CoV-2, COVID-SpiNGS project)"},{"id":"grade","text":"Grade: 1.1 (German scale, 1.0 is best)"},{"id":"exchange","text":"Exchange: NTUST, Taipei, Taiwan"}]', '[{"text":"Read the thesis (PDF)","href":"/christoph-stach-master-thesis.pdf"}]'),
	('bsc', 'education', 'B.Sc. Applied Computer Science', 'B.Sc. Applied Computer Science', 'HTW Berlin', '', '2016-04', '2019-09', '[]', '[{"id":"specialisations","text":"Specialization: Data Science"},{"id":"thesis","text":"Thesis: Investigation of Style Transfer Methods for Use on Low-Power Hardware (deep learning)"},{"id":"grade","text":"Grade: 1.6 (German scale, 1.0 is best)"},{"id":"exchange","text":"Exchange: UNINTER, Cuernavaca, Mexico"}]', '[]'),
	('apprenticeship', 'education', 'IT Management Assistant (Apprenticeship)', 'IT Management Assistant (Apprenticeship)', 'Kortmann Beton GmbH & Co. KG', '', '2009-08', '2011-06', '[]', '[{"id":"theory","text":"Completed apprenticeship alongside theoretical studies"},{"id":"grade","text":"Grade: 2.0"}]', '[]'),
	('it-assistant', 'education', 'State-Certified IT Assistant', 'State-Certified IT Assistant', 'Berufskolleg Rheine', '', '2004-09', '2008-06', '[]', '[{"id":"fachhochschulreife","text":"Including the Fachhochschulreife (university of applied sciences entrance qualification)"}]', '[]')
ON CONFLICT (`id`) DO UPDATE SET
	`name` = excluded.`name`,
	`title` = excluded.`title`,
	`organization` = excluded.`organization`,
	`location` = excluded.`location`,
	`from` = excluded.`from`,
	`to` = excluded.`to`,
	`tech` = excluded.`tech`,
	`bullets` = excluded.`bullets`,
	`links` = excluded.`links`,
	`updated_at` = unixepoch('subsec') * 1000;
--> statement-breakpoint
UPDATE `cvs` SET
	`summary` = 'Senior software engineer with a strong background in web development who owned features across the full development cycle, enforced code quality and kept software maintainable. Built LLM agents and worked with AI coding tools. Experience across enterprise, mid-sized and startup environments.',
	`core_technologies` = '[]',
	`layout` = '{"spacing":"normal","textSize":"normal","margin":"narrow"}',
	`updated_at` = unixepoch('subsec') * 1000
WHERE `id` = 'general';
--> statement-breakpoint
DELETE FROM `cv_entry_picks` WHERE `cv_id` IN ('general', 'website', 'frontend', 'ai-platform');
--> statement-breakpoint
-- A CV deleted in the admin stays deleted.
WITH `picks` (`cv_id`, `section`, `position`, `entry_id`, `bullets`) AS (VALUES
	('general', 'experience', 0, 'mbition', '["agent-platform","production-deployments","async-memory","ci-gitlab","review-pods","type-safety","observability","a2a-sdk"]'),
	('general', 'experience', 1, 'mbition-speech', '["code-quality","server-state","no-code-platform","monorepo","datatable","ui-components","rbac"]'),
	('general', 'experience', 2, 'dericon', '["workflow-builder","angular","integrations"]'),
	('general', 'experience', 3, 'slh', '["php-modernization"]'),
	('general', 'education', 0, 'msc', '["specialisations","thesis","research","grade","exchange"]'),
	('general', 'education', 1, 'bsc', '["specialisations","thesis","grade","exchange"]'),
	('general', 'education', 2, 'apprenticeship', '[]'),
	('general', 'education', 3, 'it-assistant', '["fachhochschulreife"]'),
	('website', 'experience', 0, 'mbition', '["agent-platform","production-deployments","async-memory","ci-gitlab","review-pods","type-safety","observability","a2a-sdk"]'),
	('website', 'experience', 1, 'mbition-speech', '["code-quality","server-state","no-code-platform","monorepo","datatable","ui-components","rbac"]'),
	('website', 'experience', 2, 'dericon', '["workflow-builder","angular","integrations"]'),
	('website', 'experience', 3, 'slh', '["php-modernization"]'),
	('website', 'education', 0, 'msc', '["specialisations","thesis","research","grade","exchange"]'),
	('website', 'education', 1, 'bsc', '["specialisations","thesis","grade","exchange"]'),
	('website', 'education', 2, 'apprenticeship', '[]'),
	('website', 'education', 3, 'it-assistant', '["fachhochschulreife"]'),
	('frontend', 'experience', 0, 'mbition', '["agent-platform","ci-gitlab","type-safety"]'),
	('frontend', 'experience', 1, 'mbition-speech', '["code-quality","server-state","no-code-platform","monorepo","datatable","ui-components","rbac"]'),
	('frontend', 'experience', 2, 'dericon', '["workflow-builder","angular","integrations"]'),
	('frontend', 'experience', 3, 'slh', '["php-modernization"]'),
	('frontend', 'education', 0, 'msc', '["specialisations","thesis","research","grade","exchange"]'),
	('frontend', 'education', 1, 'bsc', '["specialisations","thesis","grade","exchange"]'),
	('frontend', 'education', 2, 'apprenticeship', '[]'),
	('frontend', 'education', 3, 'it-assistant', '["fachhochschulreife"]'),
	('ai-platform', 'experience', 0, 'mbition', '["agent-platform","production-deployments","async-memory","ci-gitlab","review-pods","type-safety","observability","a2a-sdk"]'),
	('ai-platform', 'experience', 1, 'mbition-speech', '["code-quality","no-code-platform","monorepo"]'),
	('ai-platform', 'experience', 2, 'dericon', '["workflow-builder","integrations"]'),
	('ai-platform', 'experience', 3, 'slh', '["php-modernization"]'),
	('ai-platform', 'education', 0, 'msc', '["specialisations","thesis","research","grade","exchange"]'),
	('ai-platform', 'education', 1, 'bsc', '["specialisations","thesis","grade","exchange"]'),
	('ai-platform', 'education', 2, 'apprenticeship', '[]'),
	('ai-platform', 'education', 3, 'it-assistant', '["fachhochschulreife"]')
)
INSERT INTO `cv_entry_picks` (`cv_id`, `section`, `position`, `entry_id`, `bullets`)
SELECT * FROM `picks` WHERE `cv_id` IN (SELECT `id` FROM `cvs`);
--> statement-breakpoint
-- Any other CV loses the bullets that moved to another entry; a pick of a missing one is an error.
UPDATE `cv_entry_picks` SET `bullets` = (
	SELECT json_group_array(`pick`.`value`) FROM json_each(`cv_entry_picks`.`bullets`) AS `pick`
	WHERE `pick`.`value` IN (
		SELECT json_extract(`bullet`.`value`, '$.id')
		FROM `cv_entries` AS `entry`, json_each(`entry`.`bullets`) AS `bullet`
		WHERE `entry`.`id` = `cv_entry_picks`.`entry_id`
	)
)
WHERE `cv_id` NOT IN ('general', 'website', 'frontend', 'ai-platform');
