# christophstach.dev

Personal CV website of Christoph Stach, built with [Solid 2](https://v2.solidjs.com) in the SSR start mode of `@solidjs/vite-plugin`, Nitro 3 (RC), and a hand-rolled pure-CSS design system.

## Tech stack

- **Solid 2** — TSX with fine-grained reactivity, no virtual DOM; file-based routing (`filesystem-routing` + `@solidjs/router`), `"use server"` server components and functions for data
- **Vite 8 + Nitro 3 (RC)** — streaming-free async SSR, deployed to Cloudflare Workers; public pages (`/`, `/curriculum`), `/sitemap.xml`, public CV JSON endpoints, and the CV PDF are cached at the edge with the Cache API
- **Cloudflare D1 and Drizzle** — CV content and CVs, edited in the private `/admin` and printed to PDF
- **GitHub OAuth** — sealed-cookie sessions for `/admin` from Nitro's h3
- **Effect v4 (`effect/Schema`)** — validates the environment and every external input, and powers typed server effects and error handling
- **Pure CSS design system** — design tokens in `src/assets/css/tokens.css` (primitives + semantic aliases), reset in `base.css`, shared component classes in `components.css`, admin-only styles and forms split into `admin.css`, and a CSS Module per component
- **Dark mode** — a `color-mode` cookie resolved by an inline blocking head script before first paint so SSR stays cookie-independent for shared caching; semantic token overrides on `.dark`
- **Fontsource** — self-hosted IBM Plex Sans and JetBrains Mono (latin + latin-ext subsets in static weights)
- **TypeScript 7, oxlint (type-aware) / oxfmt, `node:test`** — typechecking, linting, formatting, and zero-dependency unit tests

## Development

```bash
pnpm install
cp .env.example .env   # configure GitHub OAuth and the session secret
pnpm db:migrate
pnpm dev
```

## Other scripts

```bash
pnpm build          # production build to .output
pnpm preview        # preview the production build
pnpm test           # zero-dependency unit tests via node:test (tests/*.test.ts)
pnpm lint           # oxlint with type-aware rules
pnpm lint:fix       # oxlint with automatic fixes
pnpm format         # oxfmt
pnpm format:check   # check formatting without writing files
pnpm typecheck      # tsc (TypeScript 7)
pnpm a11y           # axe-core WCAG 2.1 AA audit across light/dark and desktop/mobile
pnpm db:generate    # generate a migration after changing server/db/schema.ts
pnpm db:migrate     # apply migrations to local D1
```

## Cloudflare deployment

Use Node 24 and the pinned pnpm version. Local Vite uses the DB binding in
`wrangler.json`. Migrations create the schema only. Populate sample content before
checking public CV pages or running the accessibility audit.

The Effect stack in `infra` manages a Worker, static assets, Browser Run and D1 per
stage. Alchemy stores deployment state in Cloudflare. Keep that state across runs.
GitHub Actions verifies pull requests and pushes to main. Main deploys to
`staging.christophstach.dev` automatically once credentials are present. Use the
Deploy workflow on the current main commit for production at `christophstach.dev`.

Configure the staging and production GitHub environments independently.

| Kind      | Names                                                                                                                                                                                                                      |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Variables | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_ZONE_ID` (the .dev zone), `ADMIN_GITHUB_USER_ID`, `ADMIN_GITHUB_OAUTH_CLIENT_ID`, plus production cutover flags `PRODUCTION_DATA_READY`, `PRODUCTION_LIVE`, `ENABLE_LEGACY_REDIRECTS` |
| Secrets   | `CLOUDFLARE_API_TOKEN`, `CACHE_PURGE_TOKEN`, `SESSION_SECRET`, `CRON_SECRET`, `ADMIN_GITHUB_OAUTH_CLIENT_SECRET`                                                                                                           |
| Optional  | `JOB_SCORE_MODEL` variable (defaults to `@cf/google/gemma-4-26b-a4b-it` via the Workers AI binding; no API key required)                                                                                                   |

Create distinct GitHub OAuth apps with callback URLs ending in `/auth/github` on each
HTTPS origin. Generate independent random session and cron secrets. Grant deployment
access for the Alchemy state store, Workers, D1, custom domains, DNS and Single Redirects.
Scope the runtime purge token to cache purge on the .dev zone only.

## Cutover and recovery

1. Back up DNS, configuration and Neon. Copy all .de records including email and
   verification records to Cloudflare. Coordinate DNSSEC before changing the Namecheap
   nameservers. Keep the existing website records live until .dev is verified.
2. Use the Deploy workflow with `database_only` to provision the target database.
   Rehearse on isolated staging with sanitized data. Verify OAuth, admin changes,
   collectors, PDFs, cache purges, noindex headers and page checks.
3. Check Workers CPU and request analytics, D1 size and row usage, and Browser Run
   time under representative traffic. Stop if the free plan cannot support the load.
   Allow for both stages sharing account quotas. Budget 10 ms CPU per request,
   100,000 requests per day, 500 MB per database, 5 million row reads and 100,000
   row writes per day, and 10 browser minutes per day with at most three browsers.
4. Freeze writes including scheduled jobs, back up Neon again and import into empty
   production D1. Compare counts, checksums and foreign keys before setting the production
   variable `PRODUCTION_DATA_READY=true`. Deploy production and verify TLS, routes,
   downloads and authentication before setting `PRODUCTION_LIVE=true` (switches the
   scheduled page-checks workflow to `christophstach.dev`) and re-enabling writes.
5. Confirm .de certificates and remove conflicting web records at cutover. Set
   `ENABLE_LEGACY_REDIRECTS=true` in production and redeploy. Verify single-hop 301s
   from both .de hosts and www.christophstach.dev with paths and queries intact.
   Update external collectors, verify both properties in Search Console, submit
   https://christophstach.dev/sitemap.xml and request a change of address.
6. Before D1 accepts writes, restore the original web records to roll back.
   Once writes resume, deploy a compatible Worker or reconcile data before reverting.
   Monitor for seven days. Retire old resources only after explicit approval.
