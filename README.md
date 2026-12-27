# christophstach.dev

Personal CV website of Christoph Stach, built as a pnpm monorepo (`apps/web`, `apps/api`, `packages/contracts`, `packages/ui`, `infra`) with [Solid 2](https://v2.solidjs.com) (`@solidjs/vite-plugin`), TanStack Solid Router v2, Alchemy v2 on Cloudflare Workers, and a layered pure-CSS design system.

## Tech stack

- **Solid 2** — TSX with fine-grained reactivity, no virtual DOM; native `useHead` for document head tags and `"use server"` server components and functions for data
- **Two Workers** — the public site renders pages and holds no credentials; the private API (`apps/api`, Effect `HttpApi`) owns the database, sessions, secrets, AI, printing and the cron. The site reaches it over a service binding, through the typed contract in `packages/contracts`; it has no public address
- **TanStack Solid Router v2** — file-based routing (`@tanstack/solid-router` + `@tanstack/router-plugin`) with typed route paths and search params
- **Vite 8 + Alchemy v2 (`Cloudflare.Website.Vite`)** — streaming-free async SSR on Cloudflare Workers (with local `workerd` + D1 via `alchemy dev`); public pages (`/`, `/curriculum`), `/sitemap.xml`, public CV JSON endpoints, and the CV PDF are cached at the edge with the Cache API
- **Cloudflare D1 and Drizzle** — CV content, CVs, job postings, and auth tables, edited in the private `/admin` and printed to PDF via Cloudflare Browser Rendering
- **Better Auth + Google OAuth** — D1-backed sessions via `@better-auth/drizzle-adapter` mounted at `/api/auth/*`, restricted to `ADMIN_GOOGLE_EMAIL`
- **Effect v4 (`effect/Schema`)** — validates the environment and every external input, and powers typed server effects and error handling
- **Pure CSS design system (`@christophstach/ui`)** — `@layer reset, tokens, base, components, utilities;` in `packages/ui/src/styles/`, shared Tabler SVG icons, admin-only styles split into `admin.css`, and a CSS Module per component
- **Dark mode** — a `color-mode` cookie resolved by an inline nonce-gated head script before first paint so SSR stays cookie-independent for shared caching; semantic token overrides on `.dark`
- **Fontsource** — self-hosted IBM Plex Sans and JetBrains Mono (latin + latin-ext subsets in static weights)
- **TypeScript 7 (`@effect/tsgo`), oxlint (type-aware, `--deny-warnings`) / oxfmt, Vitest 5** — typechecking, linting, formatting, unit, integration and DOM tests, and automated `axe-core` route accessibility tests

## Request security

Per minute per edge client IP, the site permits 10 OAuth starts, 60 other auth calls,
60 collector pushes, 120 browser writes and 5 page checks across both aliases.
[Request admission and caching](docs/request-security.md) covers the bindings, byte limits
and handling of requests without a visitor IP.

## Page cache

The Cache API keeps `/`, `/curriculum`, the sitemap, the public CV JSON and the CV PDF for a
day, for anonymous GET requests without a query. Keys end in `?build=<WEB_BUILD_ID>`
(`publicCacheKey`), one id per deployment that both Workers get: the site fills the cache and reads
it, and an edit makes the API purge the same keys. Files and JSON are stored as they are.

A page is stored as a template, never as a response. Its scripts carry the nonce it was
rendered with, and the header `X-Page-Template: v1; nonce=<render nonce>; tags=<count>` names
that nonce and the number of `<script>` and `<link>` tags with it. Every visit gets a new
nonce: `HTMLRewriter` puts it into those tags (`apps/web/src/server/page-template.ts`), and the
Content-Security-Policy is built from it. The render nonce and the header are never sent, and
pages go out as `private` without validators. An entry with missing or unknown metadata, or
another tag count, is deleted and the page rendered anew; a page that can't be rewritten is
sent uncached with its own nonce. Raise `v1` when the format changes.

## Observability

Both Workers log one line of JSON per request, scheduled run and failure, with one trace id across the
two and nothing private. Exporting traces is possible and off. [Observability](docs/observability.md) has the
fields, how to find a failure, and what a destination needs.

## Development

```bash
pnpm install
cp .env.example .env   # optional locally; /auth/dev signs in without Google OAuth
pnpm dev               # starts alchemy dev (local workerd + D1 with auto-applied migrations)
```

## Other scripts

```bash
pnpm check          # format:check, lint, lint:design, check:operations, typecheck, test, and build
pnpm build          # production build of both Workers, to apps/web/dist and apps/api/dist
pnpm preview        # preview the production build
pnpm test           # every Vitest test: unit, integration (SQLite) and DOM (axe-core)
pnpm test:unit      # only the unit tests, for quick feedback
pnpm test:journey   # a browser on the built site, in local workerd
pnpm lint           # oxlint with type-aware rules (--deny-warnings)
pnpm lint:fix       # oxlint with automatic fixes
pnpm format         # oxfmt
pnpm format:check   # check formatting without writing files
pnpm typecheck      # tsc (TypeScript 7) across all workspace packages
pnpm a11y           # axe-core WCAG 2.1 AA browser audit across light/dark and desktop/mobile
pnpm check:operations  # every operation the site uses is in packages/contracts
pnpm db:generate    # generate a migration after changing apps/api/server/db/schema.ts
```

## Tests

`pnpm test` runs all of Vitest, in `packages/contracts`, `apps/api` and `apps/web`, each with up
to three projects:

| Project       | Files                                   | What it may use                                                                                                       | Limit |
| ------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ----- |
| `unit`        | the `UNIT` list in the package's config | Plain code. A database, DOM, browser or network import fails the file (`tools/unit-project.ts`), and so does `fetch`. | 5 s   |
| `integration` | every other `tests/**/*.test.ts`        | Migrated in-memory SQLite, Workers calling each other, server rendering, the repository's own source.                 | 30 s  |
| `dom`         | `apps/web/tests/**/*.test.tsx`          | jsdom, Testing Library, and axe-core on pages and components.                                                         | 30 s  |

A new `*.test.ts` file is an integration test until it's on the `UNIT` list. The 30 s are for the first
test of a file, which loads the routes or the PDF reader; on a busy machine that alone passed
Vitest's 5 s. A test that waits for time to pass uses a fake clock.

```bash
pnpm test:unit
pnpm --filter @christophstach/api exec vitest run tests/collectors.test.ts   # one file
pnpm --filter @christophstach/web exec vitest related --run src/lib/format.ts   # what uses a file
pnpm --filter @christophstach/web exec vitest --project unit                 # watch
```

`pnpm test:journey` builds the site, starts both Workers in local `workerd` with a new, empty D1
database on a free port, and drives headless Chrome through it: public pages and an editor keep the
server's elements when they hydrate, a public page marks its current link, what is typed into an
editor at once stays, a cached page has a new nonce each time, a stranger is sent to `/login`, and
the owner signs in at `/auth/dev`, saves a project's note, finds it after a reload and signs out. A
console error or warning, a CSP violation or a request to another site fails it. It needs no
credentials and gets none of yours: its secrets are made up per run. Its processes and files are
removed when it ends, fails or is killed. Before the first run:

```bash
pnpm test:journey --install-browser   # or set CHROME_PATH to a Chrome you have
```

`pnpm check` leaves the journey out, so it needs no browser. CI runs it as a job of its own
("Browser journey"), and a deployment waits for both. It prints no PDF: the API has no Browser
binding there.

## Cloudflare deployment

Use the pinned Node (`.node-version`) and pnpm (`packageManager`) versions. `alchemy dev`
and `alchemy deploy` apply D1 migrations from `apps/api/server/db/migrations` automatically.
Migrations create the schema only; populate sample content before checking public CV pages
or running the browser accessibility audit.

The Effect stack in `infra/src/alchemy.run.ts` manages per stage the site's Worker
(`Cloudflare.Website.Vite`) with its static assets, and the API's Worker with D1, Browser Rendering,
Workers AI, every secret and, in production, the cron trigger. The API has no route, domain or
`workers.dev` address. Alchemy stores local dev
state in `.alchemy/` and remote deployment state in Cloudflare (`Cloudflare.state()`). Keep
remote state across runs. Pull requests run CI checks; pushes to `main` verify and deploy to
`staging.christophstach.dev` automatically. Trigger the **Deploy** workflow manually with
`stage=production` to deploy to `christophstach.dev`.

Configure the `staging` and `production` GitHub environments independently.

| Kind      | Names                                                                                                                                               |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Variables | `CLOUDFLARE_ZONE_ID` (the `.dev` zone), `GOOGLE_CLIENT_ID`                                                                                          |
| Secrets   | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `CACHE_PURGE_TOKEN`, `SESSION_SECRET`, `CRON_SECRET`, `GOOGLE_CLIENT_SECRET`, `ADMIN_GOOGLE_EMAIL` |
| Optional  | `OTEL_EXPORTER_OTLP_ENDPOINT` variable and `OTEL_EXPORTER_OTLP_HEADERS` secret: where traces go; unset, nowhere (docs/observability.md)             |
| Optional  | `JOB_SCORE_MODEL` variable (defaults to `@cf/google/gemma-4-26b-a4b-it` via the Workers AI binding; no API key required)                            |

Create distinct Google OAuth clients (type "Web application") with redirect URIs ending in
`/api/auth/callback/google` on each HTTPS origin (e.g. `https://christophstach.dev/api/auth/callback/google` and
`https://staging.christophstach.dev/api/auth/callback/google`). Generate independent random
session and cron secrets. Grant deployment access for the Alchemy state store, Workers, D1,
custom domains, DNS, and Single Redirects. Scope the runtime purge token to cache purge on
the `.dev` zone only.

### Deployment permissions

Pull requests run CI without deployment credentials. A push to main checks the
revision before updating shared staging. To preview a branch, a trusted operator
runs Deploy with staging selected. The next staging deployment replaces that
preview. Match the staging run's commit SHA to the intended release and verify
migrations before dispatching production from main.

In GitHub Environments, restrict production to the main branch and allow
staging branches only after isolating their credentials. Require trusted
reviewers for previews because branch code runs with staging privileges.
Use a separate account token per environment (`<account>-github-staging` and
`<account>-github-production`), limited to its deployment resources. Keep all
production secrets out of repository-wide settings. Verify branch restrictions
and token scopes in GitHub and Cloudflare before enabling branch deployment.

### Releasing the two Workers together

One deployment updates the API first, then the site bound to it. They belong together: both get the
same build id, by which the site stores public pages and the API purges them. Never deploy, roll
back or edit one of them alone, e.g. in the Cloudflare dashboard.

A missing or invalid setting stops the deployment before it contacts Cloudflare, and names it.

**First release with the API Worker**

1. Take the current production commit's SHA and note it for a rollback.
2. Push to `main`, or run **Deploy** with `stage=staging`. Set `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET` and `ADMIN_GOOGLE_EMAIL` for the stage first; the others are the same as before.
3. In Cloudflare, check for that stage: the API Worker (`christophstach-website-api…`) has no domain, route or
   `workers.dev` address; the site's Worker has no secret, database, AI or Browser binding, only `API`,
   `APP_STAGE`, `WEB_BUILD_ID` and `LIMIT_*` (and the `OTEL_*` two, if set); both have the same `WEB_BUILD_ID`.
4. On the stage's own address: `/`, `/curriculum` and `/christoph-stach-cv.pdf` open, twice each. `/admin` leads
   to `/login`, and a session from before the release works only if its account has the address in
   `ADMIN_GOOGLE_EMAIL`. Sign in with Google, save a CV and see
   `/curriculum` change, open a private PDF, check a CV's pages, and sign out: `/admin` leads to `/login`
   again. `GET /api/admin/session` is a 404. The PDFs prove that Chrome gets through the site back to the API.
5. Run **Deploy** with `stage=production` for the same commit and repeat step 4 there. Exactly one Worker has the
   `*/15 * * * *` trigger: the API's. Until the site is updated, both have it for a moment; the
   `background_jobs` claims keep work from being done twice. After the next quarter of an hour the trigger's
   past events show a success.

If the deployment stops after the API and before the site, the old site keeps working by itself. Its cache then
has another build id than the API purges, but nothing asks that API yet. Run the deployment again.

**Rolling back**

1. A release from before the Google sign-in needs its `ADMIN_GITHUB_*` settings, so keep those until
   you no longer want to go back that far. Revert the release's commits on `main` and run **Deploy** for the stage. That one deployment gives the old
   site its bindings, secrets and cron trigger back, and removes the API Worker.
2. Leave D1 alone. The migrations only add, the old release ignores what it doesn't know, and sessions stay
   valid with the same `SESSION_SECRET`.
3. Wait 2 minutes, so claims of cut-off jobs end. Then check that the trigger is on the site's Worker and no
   API Worker is left, and repeat step 4 from above without its Cloudflare part.

From the second release with an API Worker on, rolling back is step 1 alone: it deploys both older Workers under
a new build id, so nothing of the newer site stays in the cache.

## Background jobs

The cron trigger (every 15 minutes in production), new postings and the admin's buttons share the
D1 table `background_jobs`, so the same work isn't done twice.

- **Reclaiming:** a claim lasts 2 minutes, longer than any run. After that the next run takes
  the work over, and the old owner can't store its result any more. A failure waits 10 minutes,
  then twice as long each time, up to a day; an exhausted Workers AI quota waits for the next UTC day.
- **Uncertain:** a model call that was cut off may have been charged, so it isn't repeated on its
  own. "Score now" or "Score again" in the admin repeats it, and so does a change of the notes or the ad.
- **Retention:** the scheduled job drops finished and failed rows after 30 days. Uncertain rows stay.
- **Reviewing:** the job's answer counts current trouble by kind and code (`trouble`). To list it:
  `select kind, entity, status, error, attempts from background_jobs where status in ('failed', 'uncertain')`.
- **Rolling back:** the table is additive, so an older release ignores it. Keep it, and wait 2 minutes
  for running claims to end before deploying a release that uses it again.
