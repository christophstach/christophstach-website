# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## Solid skills

Solid 2 is neither Solid 1.x nor React. Its agent skills ship inside the installed packages,
versioned with them; read the matching one before changing code:

- `node_modules/solid-js/skills/solid-2.0/SKILL.md` — the primer; read it before writing any
  Solid code.
- `node_modules/solid-js/skills/solid-2.0-cheatsheet/SKILL.md` — exact signatures, and the 1.x
  APIs that no longer exist.
- `node_modules/solid-js/skills/reactivity-diagnostics/SKILL.md` — the repair for each `[CODE]`
  diagnostic the dev server prints.
- `node_modules/@solidjs/web/skills/server-components/SKILL.md` — server components and their
  slots (the `"use server"` pages).
- `node_modules/@solidjs/diagnostics/skills/agent-loops/SKILL.md` — checking reactive code with
  evidence instead of reading it.

## What this is

Personal CV website for Christoph Stach (christophstach.dev), structured as a **pnpm monorepo**
(`apps/web`, `apps/api`, `packages/contracts`, `packages/ui`, `infra`) built with **Solid 2** (`solid-js`, `@solidjs/web`, `useHead`)
in the SSR start mode of `@solidjs/vite-plugin`, **TanStack Solid Router v2** (`@tanstack/solid-router`,
`@tanstack/router-plugin`, `routeTree.gen.ts`), **Vite 8**, and **Alchemy v2** (`Cloudflare.Website.Vite`,
`alchemy dev` on local `workerd`).
It runs as **two Workers**: the public site (`apps/web`) renders pages and holds no credentials; the
private API (`apps/api`, Effect v4 `HttpApi`) owns the database, sessions, secrets, Workers AI, Browser
Rendering and the cron, has no public address, and is reached over the site's `API` service binding.
What they say to each other is `packages/contracts`. The public pages (`/`, `/curriculum`), `/sitemap.xml`, their data
endpoints, and the CV PDF are cached at the edge with the Cache API. The private `/admin` area is
server-rendered behind **Better Auth** (`better-auth` + `@better-auth/drizzle-adapter`, Google OAuth
restricted to `ADMIN_GOOGLE_EMAIL`). CV content (entries, bullets, skills, projects) and the CVs,
which pick from it for `/curriculum` and the printed CV, live in Cloudflare D1, accessed with
Drizzle ORM and edited in the admin. Styling is a layered (`@layer`) pure-CSS design system shared
from `packages/ui`.

## Commands

Package manager is **pnpm** (`pnpm@12`); the Node version is pinned in `.node-version`. See root
`package.json` for the workspace script list:

- `pnpm dev` — runs `alchemy dev` (`workerd` + local D1 with auto-applied migrations).
- `pnpm check` — runs `format:check`, `lint`, `lint:design`, `check:operations`, `typecheck`, `test`, and `build`.
- `pnpm test` — runs **Vitest 5** in `packages/contracts/tests/`, `apps/api/tests/` (real migrations on
  an in-memory SQLite) and `apps/web/tests/` (including `jsdom` + `@solidjs/testing-library` + `axe-core`
  WCAG checks, and the site's middleware in front of the real API Worker). `apps/web` may import
  `@christophstach/api` in tests only.
  Each package's config splits them into the projects `unit` (its `UNIT` list; plain code, 5 s),
  `integration` (other `*.test.ts`, 30 s) and `dom` (`*.test.tsx`, 30 s). A new `*.test.ts` that needs no
  database, DOM or network goes on the `UNIT` list; `tools/unit-project.ts` refuses the rest. Don't raise a
  limit or add retries for a slow test: find what it repeats. Use a fake clock instead of waiting.
- `pnpm test:unit` — only those; one file, related files and watching are in the README's "Tests".
- `pnpm test:journey` — builds the site and drives a browser through it, with both Workers in local `workerd`
  and a throwaway D1 (`apps/web/tools/journey.ts`). Not part of `pnpm check`, but a CI job of its own that
  deployments wait for; run it after changing routing, hydration, auth, caching, CSP or `infra`.
- `pnpm check:operations` — fails when `apps/web` offers or calls an operation the contract doesn't have.
- `pnpm build` — builds both Workers (`apps/web/dist/client`, `apps/web/dist/server`, `apps/api/dist`);
  `alchemy deploy` bundles them itself (`Cloudflare.Website.Vite`, `Cloudflare.Workers.Worker`).

Database: the schema is `apps/api/server/db/schema.ts`; after changing it run `pnpm db:generate` and
commit the SQL migration in `apps/api/server/db/migrations` with its snapshot in
`apps/api/server/db/snapshots`. Never put a `meta/` folder in `migrations`: Alchemy refuses to deploy
it, which is why `apps/api/tools/db-generate.ts` keeps the snapshots apart. `alchemy dev` and `alchemy deploy` apply
migrations automatically to D1. Data changes that must ship with the code are
custom migrations (`pnpm db:generate --custom --name <name>`). The schema is strict: every rule the app's
Effect schemas enforce (enum values, slugs, ISO dates, non-empty names, salary ranges) is also a
named CHECK there, built with the helpers at the top of `schema.ts`; a new rule goes into both,
and never one stricter than what the app writes. A partial unique index allows one primary and
one website CV, so `markCvEffect` clears a role before it sets it.

Tooling is **TypeScript 7** (`tsc`, strict plus `noUncheckedIndexedAccess`,
`exactOptionalPropertyTypes`, `verbatimModuleSyntax`, patched with **@effect/tsgo** via `pnpm prepare`), **oxlint**
(type-aware, `--deny-warnings`, `correctness`/`suspicious`/`perf`/`pedantic` errors via `oxlint-tsgolint` and `@effect/tsgo/oxlint-presets`; `.oxlintrc.json`) and
**oxfmt** (`oxfmt.config.ts`). No `any` and no unchecked `as` casts: input from outside (request
bodies, server function arguments, query strings, fetched JSON, env) is decoded with **Effect v4**
(`effect` 4.2.1) `effect/Schema` (`Schema` from `"effect"`). What a request or an answer may hold is a schema of the contract
(`packages/contracts/src/schemas/`), checked on both sides; `apps/api/src/effect/schema.ts` decodes the rest.

The API's services are typed **Effect v4** effects backed by `apps/api/src/effect/` (`Database` service with
`dbQuery` and Drizzle D1 `db.batch` in `db.ts`, the tagged `AppError` hierarchy in `errors.ts`, and
`decodeUnknownEffect` in `schema.ts`). A handler ends with `Effect.mapError(toContract)`
(`apps/api/src/contract-errors.ts`), which turns a service's failure into the contract's; one the endpoint
doesn't declare is a type error. What a service may know of its deployment is `Deployment`
(`apps/api/src/deployment.ts`: dev or not, and the site's build). A failed database is a 500 or 503, never a 401:
that would sign the owner out.

Environment variables are declared with Effect `Schema` in `apps/api/src/settings.ts`. `infra/src/settings.ts`
checks them before anything is deployed, so a remote stage without a required one stops at once, and
`infra/src/alchemy.run.ts` binds them to the API alone; `apps/api/src/env.ts` reads them there on first use.
`.env.example` lists them. The site's own bindings are its stage, the request limits, `WEB_BUILD_ID` and
`API` (`apps/web/src/server/env.ts`); never give it a secret or the database.

## Planning changes

Changes are planned with **OpenSpec**. `openspec/specs/` says what the site has to do; read the matching
spec before changing its behavior. A new feature, a change of behavior or a larger refactoring starts as a
change in `openspec/changes/` (`openspec-propose`), is implemented from its `tasks.md`
(`openspec-apply-change`) and archived once it is done, which updates the specs (`openspec-archive-change`).
Small fixes, texts, dependency updates and docs need no change, but a spec they contradict is updated
with them. `openspec validate --all --strict` has to pass; `openspec view` gives an overview. Don't add
plans in another format or place.

## Branches and commits

- Work happens on a branch off `main`, named by type: `feat/…`, `fix/…`, `refactor/…`,
  `chore/…`, `docs/…` (e.g. `feat/cover-letter-export`).
- Commit messages follow Conventional Commits: `type(scope): summary`, imperative, e.g.
  `feat(admin): add a CV section` or `fix(cv): keep the PDF on two pages`.
- Every commit is atomic: it does exactly one thing, and on its own it builds and passes
  `pnpm lint` and `pnpm typecheck`. Split unrelated changes into separate commits.
- lefthook (`lefthook.yml`, installed by `pnpm install`) enforces this: pre-commit refuses
  `.env` files and runs secretlint (`.secretlintrc.json`), oxlint, `lint:design`, and oxfmt on the staged
  files; commit-msg checks the Conventional Commits header; pre-push runs `pnpm typecheck` and
  `pnpm build`. Never bypass them with `--no-verify`; fix the finding instead. A new secret env
  variable goes into the pattern rule in `.secretlintrc.json`.

## Architecture

Paths that start with `src/` are below `apps/web`; everything of the API is written with `apps/api`.

**The API and its contract.** `packages/contracts/src/api/` declares every operation as an `HttpApi`
endpoint: address, schemas, errors, and by `CallerOf` who calls it. `apps/api/src/<area>/routes.ts` answers them,
and `apps/api/src/api.ts` puts the areas together. The site asks in two ways:

- `callApi((api) => api.adminReads.cvs())` (`src/server/private-api.ts`), the typed client, inside `"use server"`
  functions and the page guard. It carries the visitor's cookie and throws an `HttpError` with the API's status
  and words. It stays on the server: in the browser it would cost 70 kB (gzip).
- `forward` (`src/server/api/forward.ts`) hands a request to a public address of the API on as admission let it
  through, minus the headers only our own parts may set, and its answer back untouched (redirects, each
  `Set-Cookie`, streams). Which addresses those are comes from the contract: an operation whose caller is
  `"site"` has none, e.g. `/api/admin/session`.

A new operation needs an endpoint in the contract, a handler, and for the admin a server function listed in
`packages/contracts/tools/server-functions.ts`. The API sees the public URL, which decides cookie names,
callbacks and the address Chrome prints.

**Routing is file-based**: `src/routes/`, read by `@tanstack/router-plugin` into
`src/routeTree.gen.ts`. `src/routes/_site/` holds the public pages under the `_site.tsx`
layout (header, footer, head tags); `src/routes/admin/_shell/` holds the admin pages under the
`_shell.tsx` layout (sidebar); the print pages (`/cv-print`, `/admin/cv-print/<id>`,
`/admin/cover-letter-print/<id>`) sit outside both. Endpoints (`/api/…`,
`/christoph-stach-cv.pdf`, `/auth/google`) aren't routes: `src/server/api/router.ts` answers `/robots.txt` and `/about-me` and forwards the API's,
called from `src/middleware.ts` before the pages. Links use the typed `paths`
(`src/lib/paths.ts`; e.g. `paths.admin.cvs(id, { new: "1" })`, and an empty query value is
dropped); URLs that aren't pages are constants in `src/data/endpoints.ts`. Never write a
page path by hand.

**Server pages and server functions.** `/` and `/curriculum` load their data in the route's
`loader`, through a `"use server"` function. The home page's career chart (`src/lib/career.ts`) comes from the
website CV, so both pages are renewed when that CV changes (`WEBSITE_PATHS` in `apps/api/src/cv/public-paths.ts`). The public head tags come from the per-path table
in `_site.tsx`.
Data the app reads is defined once with `defineQuery` (`src/lib/query.ts`, a small Solid adapter
over **TanStack Query Core**; reads in `src/lib/admin/…`, `src/lib/cv-print.ts`), its body
`"use server"`: the route's `loader` calls `preloadQuery(adminCvsQuery())`, the page
`createQuery(adminCvsQuery)`, and both share one request. Answers stay fresh until a write, live in
memory only (one client per request on the server), and are dropped on sign-out, a 401/403 or
another account. Admin writes are `"use server"` functions wrapped in `adminAction`
(`src/lib/admin/mutation.ts`, using Solid's `action()`), whose `WRITES` map names the reads each
write changes, derived counts and linked records included; extend it when a list starts showing
another table's data. A request the site refuses before the function runs (another origin, too many requests) is no word about the
session: `src/lib/send-server-function.ts`, installed by `src/client-setup.ts`, throws it without a status.
One rule keeps the client build working: server-only modules (`src/server/**`, marked `import "server-only"`) are
imported with `await import()` inside the `"use server"` body, never at the top of a module the
client sees. Server function arguments travel as JSON:
leave an unset field out of an object argument instead of passing `undefined`. Since
a write refetches reads, anything that
runs Chrome (page checks) is a plain `"use server"` function, not a query or action, and the
background ones only start on a request (`cvChecks.request()` in `src/lib/admin/page-checks.ts`). Every admin operation has the contract's session middleware (`apps/api/src/auth/guard.ts`), so the API
checks the session itself; the page guard in `src/middleware.ts` only spares a render. The one
exception is the scheduled page check (`/api/admin/page-checks`, `apps/api/src/schedule/page-check-job.ts`):
a Cloudflare Workers Cron Trigger (`*/15 * * * *` on production, on the API Worker alone, wired in
`infra/src/alchemy.run.ts` and `apps/api/src/worker.ts`) invokes it every 15
minutes with `CRON_SECRET`, and it seals a session only for its own Chrome
to measure every CV and letter without a page check on this build; first it reads the company
job boards that are due (`runDueCollectorsEffect`), then describes the postings' new companies
(`checkCompaniesEffect`), then finds the text of ads that came without one (`fillAdTextsEffect`), then
scores the postings due for it (`scorePostingsEffect`).

**Background work** (boards, company checks, ad texts, scores, page checks) is started by the
scheduled job, new postings and clicks alike, so each piece is claimed first in the
`background_jobs` ledger (`apps/api/src/background-jobs.ts`; one row per kind, entity and input
revision). A new kind of work, or a new trigger, goes through `runJobEffect` or `claimJobsEffect`;
its result is written in one `db.batch` with `markDone`, every write guarded by `owned` or
`requireOwned`. Pass `readAt` from before the state that made the work due was read, `deliberate`
when someone asked for exactly this, and `unsafe` for an effect outside that can't be undone (a
model call): with an unknown outcome it stays "uncertain" until someone repeats it. The ledger and
its log lines hold codes only, never a message, an id or `cause`. Calls that are safe to repeat use
`retryTransientEffect` (`apps/api/src/retry.ts`) with the run's deadline.

**Telemetry** (`docs/observability.md`) is one line of JSON per event from both Workers, in codes and
numbers only. A service method is `Effect.fn("<area>.<method>")(…)`, which names its span; log with
`Effect.logWarning("Fixed text.", { code })`. An event or a field that `packages/contracts/src/telemetry/fields.ts`
doesn't list is dropped; never list one for an address, an id, a name or an error's words. Never use
`console`, and never put a caught error's message into a thrown one. `fetchApi` alone sets the
trace header the API trusts. OTLP export is off; don't set a destination without the owner's approval.

**Content is data, not markup.** CV content lives in the database, typed by the interfaces in `packages/contracts/src/data/cv.ts` (`src/data/` and `src/lib/` re-export
what the site uses of the contract's) (`TimelineEntry`, `EntryRecord`, `SkillGroup`, `Profile`, `CvContent`). The
profile (one row of `cv_profile`, at `/admin/content/profile`), timeline entries (`cv_entries`,
bullets as an ordered jsonb list), skill groups (`skill_groups`) and projects (`projects`) are
edited in the admin under `/admin/content/experience`, `education`, `skills` and `projects`;
`apps/api/src/cv/cv-content.ts` loads and writes them, `projects.ts` does the projects, and `publish.ts` purges
the public pages a write changes. Entries, bullets and skill groups carry
stable ids that can't change once created, and **CVs** pick them by id, in order.
CVs are rows in `cvs`/`cv_entry_picks`, typed by `Cv` in
`src/data/cvs.ts`, edited at `/admin/cvs/<id>`; `apps/api/src/cv/cvs.ts` holds their database access. Saving a CV checks every id against the content (`printCvEffect` in
`packages/contracts/src/lib/cv.ts`), and a stored one that picks what is gone is a 400; deleting an entry, bullet, skill group or project takes it out of
every CV. Two CVs hold a public role and can't be deleted: the primary one is the
printed CV (`/cv-print`, `/christoph-stach-cv.pdf`), the website one feeds `/curriculum`
(`/api/cv-website`). The others are private, at `/admin/cv-print/<id>` and `/api/admin/cv/<id>`.
All CVs render through the one `CvDocument.tsx`, so a CV changes content, never the
design. A CV picks layout steps (`CV_LAYOUT_STEPS` in `src/data/cv-print-layout.ts`) that
`CvDocument.tsx` turns into `--cv-space`, `--cv-scale` and its `@page` margin; "Check pages"
prints unsaved steps through `?spacing=…&textSize=…&margin=…` on `/admin/cv-print/<id>`, shown,
never stored. CV texts are plain except for links written as `[text](https://…)`, so render
them through `CvText.tsx`. Dates are ISO month strings formatted with `formatMonth`
(`src/lib/format.ts`).

**Design direction** (the look, wording and motion, and the brief for the frontend-design
skill) is in `DESIGN.md`. Read it before changing or adding UI.

**CSS design system is layered, in `packages/ui/src/styles/`: `index.css` (public + shared) and `admin.css` (loaded by `AdminShell.tsx` so public pages never ship admin/form CSS):**

1. `fonts.css` — Epilogue (400, 600, 700) and JetBrains Mono (400, for code) from Fontsource (latin + latin-ext subsets),
   static weights. The paper's fonts are in `print-fonts.css`, which only `print.css` imports.
2. `tokens.css` — two tiers: _primitives_ (raw scales) and _semantic aliases_
   (`--color-text`, `--color-action`, …). **Components must consume only semantic aliases,
   never primitives.** Dark mode overrides the semantic aliases under `.dark`. `--color-accent` marks what is
   current (and the focus), never an action.
3. `base.css` — reset / element defaults.
4. `components.css` — shared global classes (`.button`, `.state`, `.terms`,
   `.icon-button`, `.section-title`, `.text-link`, …). Reuse these before inventing new styles.
5. `utilities.css` — layout helpers (`.container`).
6. `admin.css` (importing `forms.css`) — admin-only panels (`.panel`, `.admin-page`, `.admin-head`,
   `.role-tag`, `.admin-status`, …) and native form controls (`.field`, `.input`, `<input type="checkbox">`). Controls stay native; don't restyle them per component.

Each entry (`index.css`, `admin.css`, `print.css`) starts with the same `@layer` order: the one a page loads first sets it.

Per-component styling is a CSS Module next to the component (`Name.module.css`, admin pages in
`src/components/admin/page-*.module.css`); global classes are written as plain strings, module
classes through `styles.x` or `styles["x--y"]`. Don't mix them up: a global class name used
through `styles` is `undefined`, a module class written as a string never matches.

**Dark mode** is a `color-mode` cookie (`light`/`dark`/`system`, `src/lib/color-mode.ts`).
SSR stays cookie-independent (`src/Document.tsx`) so public pages can be edge cached without
varying by cookie; a tiny blocking inline script as the first child of `<head>`
(`src/color-mode-script.ts`) reads the `color-mode` cookie (or `prefers-color-scheme` when
`system`/unset) and toggles `<html class="dark">` synchronously before first paint.
`ThemeToggle.tsx` cycles system → light → dark and writes the cookie.

**Icons** are Tabler SVG paths inlined as components in `packages/ui/src/components/icons.tsx`
(re-exported by `src/components/icons.tsx`); no icon
runtime ships.

**Caching** is in `src/server/edge-cache.ts`; the purge is the API's (`apps/api/src/print/purge.ts`). Public pages, public CV APIs, sitemap and CV PDF use the Cache API,
keyed by build (`publicCacheKey`), since a cached page links scripts that only its own build has. The build is
`WEB_BUILD_ID`, one id per deployment that `infra/src/alchemy.run.ts` binds to both Workers: the API purges the keys the
site stored, and marks page checks with it. A write purges the affected URLs via Cloudflare; local dev skips that. See the README for bindings.

**Admin and auth.** Better Auth (`apps/api/src/auth/better-auth.ts`) handles `/api/auth/*`; `/auth/google` (`apps/api/src/auth/sign-in.ts`) starts its Google OAuth. Only `ADMIN_GOOGLE_EMAIL`, verified by Google, can sign in.
Sessions are rows in D1 with a signed cookie (`apps/api/src/auth/session.ts`; the first of the
comma-separated `SESSION_SECRET` signs). `src/middleware.ts`
redirects anonymous `/admin/**` requests to `/login`, before anything renders, and answers 503 when the API can't say. Sidebar sections
are data in `src/data/admin.ts`. Admin reads are queries in `src/lib/admin/queries.ts` (keys
`admin-cvs`, `admin-applications`, `admin-cover-letters`, `admin-cv-content`, `admin-projects`, `admin-profile`,
`admin-user`, `admin-postings`, `admin-collectors`, `admin-companies`, `admin-job-search`). Editors keep their form in `useDraft` (`src/lib/admin/draft.ts`): a store that
follows the stored value, reconciled by id, compared by content so refetches don't reset
typing; it asks before leaving with unsaved changes. Change store arrays in place (`setItems` in
`src/lib/admin/picks.ts`) and key lists by a stable field. Shared admin components:
`AdminTable` (overview lists: search, opt-in tabs for the main split, a bar of multi-select
filters that open as popovers with counts and show ticked values as chips, sorting, pages of
25, opt-in reorder, opt-in ticking rows for bulk actions; a filter hides options no row has
and itself when one value is left, `more` puts it behind "More filters", and a row can give
several values, e.g. a YC company is also VC; its state lives in the page's query string,
`src/lib/admin/table-url.ts`, defaults left out, so reload and back/forward keep it: typing
replaces the history entry, everything else pushes one), `AdminFormSection`,
`AdminSaveBar`, `AdminMenu`, `AdminLinkRows`, `AdminCvRows` (a CV's picks).

**Applications** are private to the admin (`applications`, `apps/api/src/applications/applications.ts`, edited
at `/admin/applications/<id>`): the job (with workplace and salary, the `JobTerms` it shares with
postings: `packages/contracts/src/schemas/job-terms.ts`, `AdminJobTerms.tsx`), its status and next step, contacts and
history (jsonb lists, ids unique within the application), and the CV sent with it. An
application exists once you prepare one ("preparing" until sent); parking a job is a favourite
posting. Status and source are the
fixed lists in `src/data/applications.ts`; `src/lib/application.ts` says when a next step is due.
An application has at most one cover letter (unique `cover_letters.application_id`), and
deleting it deletes the letter. "Mark as sent" freezes the CV and letter as they print then
into `applications.sent` (`apps/api/src/applications/sent-copies.ts`; the copy keeps a list of letters, at most
one); it's read through the Effect schema in `packages/contracts/src/data/sent-copy.ts`, since the renderers may
change after it was stored, and printed from `/admin/sent-print/<id>` and `/admin/sent-print/<id>/<letter>`.

**Postings** are job ads to apply to (`job_postings`, `apps/api/src/postings/postings.ts`, the inbox at
`/admin/postings`), unique by source and external id, so a job found twice is stored once.
**Collectors** bring them in (`collectors`, `apps/api/src/collectors/collector-store.ts`, at
`/admin/collectors`): each has a type, push (sent to) or pull (run by the admin). A push collector
has a secret shown once and stored only as its SHA-256, and gets a POST to
`/api/collectors/<id>` with `Authorization: Bearer <secret>`; that endpoint checks the secret instead of a session. The pull type `ats-board` reads one company's public job board
(Greenhouse, Lever, Ashby or Personio; readers in `apps/api/src/collectors/ats/`, careers
addresses in `src/lib/ats-board.ts`), configured by the `board` jsonb (`AtsBoard`: provider,
board name, company, title and location filters). It has no secret; the scheduled job runs each
active one every 6 hours, and "Run now" any time. A run stores the jobs that pass the filters
(external id `<board>:<job id>`, the job's JSON or XML as `raw`) and dismisses the collector's
"new" postings the board no longer lists (`dismissClosed`), never favourites or ones with an
application. Each push type's reader is in
`apps/api/src/collectors/` (`PUSH_COLLECTORS`): `linkedin-email` reads LinkedIn's job alert mails,
sent by the Gmail script `apps/web/tools/linkedin-alerts.gs`, and keeps the mail as `raw` so "Read again"
can parse it anew. Its plain body gives title, company and location; only the HTML body has each
job's workplace and salary (yearly, `apps/api/src/collectors/salary.ts`). The mail's day becomes
the posting date; a job in several alerts keeps the earliest. LinkedIn gives a reposted job, or one
posted per city, a new id: the admin marks postings with the same company and title as likely
duplicates (`findDuplicates` in `src/lib/posting.ts`), never merges them. A posting found again
keeps its edits and only fills the fields it lacks. "Add by URL" (`readUrlEffect`) reads a page's JSON-LD `JobPosting`; it never fetches
LinkedIn, whose links keep only the job id. "Create application" copies a posting into an
application (`applications.posting_id`). That link is what marks a posting as applied to: its
own status is only new, favourite or dismissed, and the inbox shows the application's status
instead. Sample mails go in `apps/web/tools/samples/`, which git ignores: they're private.

**Companies** describe who the postings come from (`companies`, `apps/api/src/companies/companies.ts`, at
`/admin/companies`): field, headquarters (an ISO country code), funding, website and a note,
typed in `src/data/companies.ts`. A posting has no link to its company: it matches by name
(`companyKey` in `src/lib/posting.ts`, without legal forms like GmbH), unique per company, so
`/admin/companies` also lists the postings' companies not yet described. They describe
themselves, for free (`apps/api/src/enrichment/company-check.ts`): every name a posting gives gets a row,
checked once and again after 30 days against the Y Combinator list (the unofficial yc-oss
JSON: batch, country, industry), Wikidata (one SPARQL query searches 15 names: country,
stock exchange, parent, website) and the ads' own text ("YC W25", "Series A", known
investors), readers in `apps/api/src/enrichment/company-facts/`. Found facts only fill empty fields, so
typed ones stay; `batch` and `sources` are only ever found. Checks run after a collector
run, when a posting is added or saved, from the company's "Check again", and in the scheduled
job (`/api/admin/page-checks`), which takes what the others left. The postings list shows a
company's labels ("YC W25", "VC", "AI", "US"; `companyLabels` in `src/lib/company.ts`) and
filters by them.

**Scores** say how well a posting fits (`job_postings.score*`, `apps/api/src/enrichment/posting-score.ts`):
a language model reads the CV content, the search notes (one row of `job_search`,
`apps/api/src/postings/job-search.ts`, edited at `/admin/postings/scoring`, query key `admin-job-search`) and
the CV list, and answers 0–100, up to three reasons and concerns, and the CV to send, which
"Create application" then picks. It runs through the native Cloudflare Workers AI binding (`env.AI`)
with `JOB_SCORE_MODEL` (default `@cf/google/gemma-4-26b-a4b-it`) inside the free tier
(10,000 Neurons/day, hard-capped on Free with no overage charges). Due are postings
not dismissed, not applied to, and unscored, scored with another model, or scored before the notes last changed; the
scheduled job scores them newest first, one at a time, "Score now" and a posting's "Score
again" on demand. New postings from a collector or "Add by URL" are scored as they come in
(`scoreSoonEffect`: after the response through the API Worker's `waitUntil`). A run stops early on fatal errors (e.g. quota exhausted) and skips isolated per-posting failures.

**Ad texts** fill postings that came without one (LinkedIn's mails; `apps/api/src/enrichment/ad-texts.ts`):
the company's boards at Greenhouse, Lever, Ashby and Personio are read under names guessed from
its name and website, and a job with the same title lends its text (`job_postings.ad_text_url`
says where from). Each posting is searched once (`ad_text_checked_at`), as it comes in and in
the scheduled job; a found text makes its score stale. A fit scored without text has a dashed
edge.

**Cover letters** are private to the admin, each the one letter of an application (`cover_letters`,
`apps/api/src/applications/cover-letters.ts`, edited at `/admin/cover-letters/<id>`). Name and contact come
from the profile, the role under the name from the application's CV or else the profile; the
job (the subject's default wording names it) is the application's too.
`CoverLetterDocument.tsx` is printed from `/admin/cover-letter-print/<id>` and shown live in the
editor; it shares `CvHead.tsx` and the `.cv-paper` palette with the CV. A letter has one fixed
layout (`COVER_LETTER_MARGIN_MM`), and its page check flags more than one page. Language
(`en`/`de`) sets the date format and the default wording (`COVER_LETTER_WORDING`).

**SEO/meta** (canonical, OG/Twitter tags, `og:locale`, and one linked JSON-LD graph of `WebSite`, `Person`
and page per indexable page) is `SiteMeta` in `src/seo.tsx`; the public titles are in `src/routes/_site.tsx`, admin titles come from
`AdminMeta`.

## Gotchas

- Solid 2 APIs differ substantially from Solid 1.x docs. Check names against
  `node_modules/solid-js/CHEATSHEET.md`, and fix every Solid diagnostic the dev
  server prints (`[CODE]` lines; repairs in the `reactivity-diagnostics` skill).
- The browser's router is made when `src/App.tsx` loads, before `hydrate()`; never create it, or
  write any store a page reads, while the page hydrates. Parts that hydrate later (a lazy route)
  see the value from before the write, and the server's page is replaced with what was typed in it.
  jsdom with eager routes doesn't show this; `pnpm test:journey` checks it.
- `src/routeTree.gen.ts` is generated by the dev server and the build, and committed; run one of
  them after adding a route, before `pnpm typecheck`.
- The plugin's dev CSS inlining treats `` $` `` in a stylesheet as a replace pattern; don't
  write that sequence in CSS comments.
- pnpm enforces a minimum release age; `pnpm-workspace.yaml` lists the deliberate exceptions.
- The Open Graph social card (`public/images/og.png`, 1200×630) is generated from the
  `tools/og-card.html` template, not hand-painted. Regenerate after editing the template with:
  `google-chrome --headless=new --hide-scrollbars --window-size=1200,630 --screenshot=public/images/og.png tools/og-card.html`
- The downloadable CV (`/christoph-stach-cv.pdf`) is not a file in the repo. The API prints the site's
  `/cv-print` page through `apps/api/src/print/cv-pdf.ts` (one Chrome at a time per instance) with
  `@cloudflare/puppeteer` on its `BROWSER` binding, and the site's Cache API caches it. Chrome comes back through
  the site, which asks the API for the page's data: a print page may read, never print. `alchemy dev` serves the
  binding with a Chrome it downloads, which is x64 on Linux, so on an ARM machine prints answer 503. Page breaks are CSS rules in `CvDocument.module.css`; don't tune the spacing to
  move a break (a CV fills its pages with its layout steps). The CV editor shows how
  full each page is (`apps/api/src/print/cv-pages.ts`, `AdminCvPdf.tsx`, rules in
  `src/lib/cv-layout.ts`); the result is stored as `page_fills` with the `WEB_BUILD_ID` that made it, and after a deploy the admin shell re-checks every CV in the background
  (`src/lib/admin/page-checks.ts`). The serverless Chromium has no system fonts, so the PDF must
  only use the site's own fonts.
- `public/images/hero.png` is a crawler-facing copy of `public/images/hero.webp` for the
  JSON-LD `Person.image`. Keep the two in sync.
