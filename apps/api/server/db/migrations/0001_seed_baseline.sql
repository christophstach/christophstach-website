-- Initial CV baseline content seeded from the archived PostgreSQL seed migrations.
-- Uses INSERT OR IGNORE so it seeds empty databases once without overwriting later edits.
INSERT OR IGNORE INTO `cv_profile` (`id`, `name`, `role`, `location`, `email`, `phone`, `links`) VALUES
	(1, 'Christoph Stach', 'Senior Full-Stack Engineer', 'Berlin, Germany', 'christoph.stach@gmail.com', '+49 176 480 97681', '[{"label":"Website","href":"https://christophstach.dev"},{"label":"GitHub","href":"https://github.com/christophstach"},{"label":"LinkedIn","href":"https://linkedin.com/in/christoph-stach-7586b958"}]');
--> statement-breakpoint
INSERT OR IGNORE INTO `cv_entries` (`id`, `section`, `name`, `title`, `organization`, `location`, `from`, `to`, `tech`, `bullets`, `links`) VALUES
	('mbition', 'experience', 'MBition GmbH (Mercedes-Benz)', 'Senior Full Stack Engineer', 'MBition GmbH (Mercedes-Benz)', 'Berlin', '2023-10', '', '["TypeScript","Vue","Nuxt","NestJS","Python","FastAPI","LLMs","Model Context Protocol (MCP)","Kubernetes","PostgreSQL","MongoDB"]', '[{"id":"no-code-platform","text":"Built Speech Platform, a no-code platform for configuring and deploying Mercedes-Benz speech applications, and ship features on it end-to-end in Vue and Nuxt with strict TypeScript, zod-validated REST contracts, and realtime updates over WebSockets"},{"id":"agent-platform","text":"Own the Python platform that hosts our LLM agents on Kubernetes, providing the shared FastAPI service, base classes, and CI/CD that agent teams build on"},{"id":"async-memory","text":"Cut the platform''s memory use by 75% (4 GB to 1 GB) by re-architecting it from synchronous to fully asynchronous Python, removing the need for multiple worker processes"},{"id":"ci-gitlab","text":"Halved CI/CD runtime by migrating the project from GitHub to GitLab and parallelizing the pipelines; each merge request now spins up its own Kubernetes pod, giving 140 contributors a production-like environment to validate changes in"},{"id":"type-safety","text":"Fixed ~5,000 pre-existing type errors and made the codebase unit-testable by decoupling it with dependency injection and enforcing quality gates in CI (Ruff linting, ty static type checking, and a pytest suite)"},{"id":"monorepo","text":"Cut build times by ~50% by consolidating multiple products into a pnpm monorepo, sharing types end to end and enforcing them in CI"},{"id":"ai-dev","text":"Led AI-assisted development across the team: authored the AGENTS.md instruction set and reusable agent skills, and set up a team wiki in the Open Knowledge Format (OKF) to make organizational knowledge agent-consumable"},{"id":"datatable","text":"Replaced tables hand-built per screen with one fully typed Vue datatable behind every list screen, with server-side pagination, sorting, and configurable filters that compile into a single database query"},{"id":"rbac","text":"Built a Role-Based Access Control (RBAC) system with CASL.js, enforcing one permission definition across both the Nuxt UI and the NestJS API"}]', '[]'),
	('dericon', 'experience', 'DERICON GmbH', 'Frontend Engineer (Working Student)', 'DERICON GmbH', 'Berlin & Frankfurt', '2016-12', '2023-10', '["Vue","Nuxt","React","Remix","TypeScript","Angular"]', '[{"id":"workflow-builder","text":"Launched a graph-based no-code workflow builder (React/Remix) that let non-technical users model and deploy workflows independently"},{"id":"angular","text":"Delivered new features on an Angular-based frontend, modernizing components and improving performance and accessibility"},{"id":"integrations","text":"Built middleware and UI integrations to bridge legacy systems with modern REST APIs, simplifying data flows and de-risking migrations"}]', '[]'),
	('slh', 'experience', 'SLH GmbH', 'Full Stack Developer', 'SLH GmbH', 'Schüttorf', '2011-10', '2014-11', '["JavaScript","ExtJS","REST","PHP","Symfony","MySQL"]', '[{"id":"php-modernization","text":"Modernized a legacy frameset-based PHP application into a modular front-end/back-end architecture, rebuilding the UI with ExtJS on a clean PHP backend"},{"id":"stakeholders","text":"Collaborated with stakeholders to prioritize requirements, deliver new features, and resolve defects quickly"}]', '[]'),
	('msc', 'education', 'M.Sc. Applied Computer Science', 'M.Sc. Applied Computer Science', 'HTW Berlin', '', '2019-10', '2023-10', '[]', '[{"id":"thesis","text":"Thesis: Explorative Analysis of Data from Nanopore-Based DNA Sequencing to Identify Dilution Effects"},{"id":"specialisations","text":"Specialisations: AI, Deep Learning, Data Science, Bioinformatics"},{"id":"grade","text":"Grade: 1.1"},{"id":"exchange","text":"Exchange: NTUST, Taipei"}]', '[{"text":"Read the thesis (PDF)","href":"/christoph-stach-master-thesis.pdf"}]'),
	('bsc', 'education', 'B.Sc. Applied Computer Science', 'B.Sc. Applied Computer Science', 'HTW Berlin', '', '2016-04', '2019-09', '[]', '[{"id":"thesis","text":"Thesis: Style transfer for photos using deep learning"},{"id":"grade","text":"Grade: 1.6"},{"id":"exchange","text":"Exchange: UNINTER, Cuernavaca, Mexico"}]', '[]'),
	('apprenticeship', 'education', 'IT Management Assistant (Apprenticeship)', 'IT Management Assistant (Apprenticeship)', 'Kortmann Beton GmbH & Co. KG', '', '2009-07', '2011-07', '[]', '[{"id":"theory","text":"Completed apprenticeship alongside theoretical studies"},{"id":"grade","text":"Grade: 2.0"}]', '[]');
--> statement-breakpoint
INSERT OR IGNORE INTO `skill_groups` (`id`, `name`, `title`, `items`, `position`) VALUES
	('frontend', 'Frontend', 'Frontend', '["React","Next.js","Vue","Nuxt","Remix","TypeScript","JavaScript","Tailwind","TanStack","React Server Components"]', 0),
	('backend_api', 'Backend & API', 'Backend & API', '["Python","FastAPI","Node.js","NestJS","REST APIs","zod"]', 1),
	('data', 'Data', 'Data', '["PostgreSQL","MongoDB","Prisma","Drizzle"]', 2),
	('ai_llm', 'AI & LLM', 'AI & LLM', '["LLMs","AI Agents","Model Context Protocol (MCP)","RAG","LangChain","Prompt Engineering"]', 3),
	('infra_cicd', 'Infrastructure & CI/CD', 'Infrastructure & CI/CD', '["Docker","Kubernetes","GitLab CI","pnpm Monorepos"]', 4),
	('practices', 'Practices', 'Practices', '["AI-Assisted Development (Claude Code, GitHub Copilot)","Unit Testing (Vitest, Jest, pytest)","Dependency Injection","Code Review","Agile","Scrum"]', 5);
--> statement-breakpoint
INSERT OR IGNORE INTO `projects` (`id`, `name`, `title`, `description`, `tech`, `created_at`) VALUES
	('ai-agent-platform', 'AI Agent Platform', 'AI Agent Platform', 'The common runtime multiple Mercedes-Benz agent teams build their LLM agents on, with Agent-to-Agent and Model Context Protocol interoperability.', '["Python","FastAPI","LLMs","A2A","MCP","Kubernetes","GitLab CI"]', (unixepoch('subsec') * 1000) - 3000),
	('speech-platform', 'Speech Platform', 'Speech Platform', 'No-code platform for configuring and deploying speech applications for Mercedes-Benz.', '["Vue","Nuxt","Tailwind","NestJS","PostgreSQL","MongoDB","Websockets"]', (unixepoch('subsec') * 1000) - 2000),
	('crowds-ui', 'Crowds UI', 'Crowds UI', 'Workflow editor with graph-based task views and dynamic form generation to streamline internal processes.', '["React","Remix","Tailwind"]', (unixepoch('subsec') * 1000) - 1000);
--> statement-breakpoint
INSERT OR IGNORE INTO `cvs` (`id`, `label`, `role`, `summary`, `projects`, `core_technologies`, `skills`, `is_primary`, `is_website`, `created_at`) VALUES
	('general', 'General', 'Senior Full-Stack Engineer', 'Started with an IT apprenticeship and a full-time developer role, then earned a B.Sc. and an M.Sc. (1.1) in computer science while working alongside. Now building platforms at Mercedes-Benz.', '[]', '["TypeScript","Vue","Nuxt","React","Next.js","Tailwind","NestJS","Python","LLMs","Kubernetes"]', '[]', 1, 0, (unixepoch('subsec') * 1000) - 4000),
	('frontend', 'Frontend', 'Senior Frontend Engineer', 'Started with an IT apprenticeship and a full-time developer role, then earned a B.Sc. and an M.Sc. (1.1) in computer science while working alongside. Now building platforms at Mercedes-Benz.', '[]', '["TypeScript","Vue","Nuxt","React","Next.js","Tailwind","NestJS","Python","LLMs","Kubernetes"]', '["frontend","backend_api","infra_cicd"]', 0, 0, (unixepoch('subsec') * 1000) - 3000),
	('ai-platform', 'AI & Platform', 'Senior Platform Engineer (AI)', 'Started with an IT apprenticeship and a full-time developer role, then earned a B.Sc. and an M.Sc. (1.1) in computer science while working alongside. Now building platforms at Mercedes-Benz.', '[]', '["TypeScript","Vue","Nuxt","React","Next.js","Tailwind","NestJS","Python","LLMs","Kubernetes"]', '["ai_llm","backend_api","infra_cicd"]', 0, 0, (unixepoch('subsec') * 1000) - 2000),
	('website', 'Website', 'Senior Full-Stack Engineer', '', '["ai-agent-platform","speech-platform","crowds-ui"]', '["TypeScript","Vue","Nuxt","React","Next.js","Tailwind","NestJS","Python","LLMs","Kubernetes"]', '[]', 0, 1, (unixepoch('subsec') * 1000) - 1000);
--> statement-breakpoint
INSERT OR IGNORE INTO `cv_entry_picks` (`cv_id`, `section`, `position`, `entry_id`, `bullets`) VALUES
	('general', 'experience', 0, 'mbition', '["no-code-platform","agent-platform","async-memory","ci-gitlab","type-safety","monorepo","ai-dev"]'),
	('general', 'experience', 1, 'dericon', '["workflow-builder","angular","integrations"]'),
	('general', 'experience', 2, 'slh', '["php-modernization"]'),
	('general', 'education', 0, 'msc', '["specialisations","grade","exchange"]'),
	('general', 'education', 1, 'bsc', '["thesis","grade","exchange"]'),
	('general', 'education', 2, 'apprenticeship', '[]'),
	('frontend', 'experience', 0, 'mbition', '["no-code-platform","datatable","rbac","monorepo","type-safety","ai-dev"]'),
	('frontend', 'experience', 1, 'dericon', '["workflow-builder","angular","integrations"]'),
	('frontend', 'experience', 2, 'slh', '["php-modernization"]'),
	('frontend', 'education', 0, 'msc', '["specialisations","grade","exchange"]'),
	('frontend', 'education', 1, 'bsc', '["thesis","grade","exchange"]'),
	('frontend', 'education', 2, 'apprenticeship', '[]'),
	('ai-platform', 'experience', 0, 'mbition', '["agent-platform","async-memory","ci-gitlab","type-safety","ai-dev","no-code-platform"]'),
	('ai-platform', 'experience', 1, 'dericon', '["workflow-builder","integrations"]'),
	('ai-platform', 'experience', 2, 'slh', '["php-modernization"]'),
	('ai-platform', 'education', 0, 'msc', '["specialisations","grade","exchange"]'),
	('ai-platform', 'education', 1, 'bsc', '["thesis","grade","exchange"]'),
	('ai-platform', 'education', 2, 'apprenticeship', '[]'),
	('website', 'experience', 0, 'mbition', '["no-code-platform","agent-platform","async-memory","ci-gitlab","type-safety","monorepo","ai-dev","datatable","rbac"]'),
	('website', 'experience', 1, 'dericon', '["workflow-builder","angular","integrations"]'),
	('website', 'experience', 2, 'slh', '["php-modernization","stakeholders"]'),
	('website', 'education', 0, 'msc', '["thesis","specialisations","grade","exchange"]'),
	('website', 'education', 1, 'bsc', '["thesis","grade","exchange"]'),
	('website', 'education', 2, 'apprenticeship', '["theory","grade"]');
