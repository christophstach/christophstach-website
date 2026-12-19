# christophstach.dev

Personal CV website of Christoph Stach, built as a pnpm monorepo (`apps/web`, `packages/ui`, `infra`) with [Solid 2](https://v2.solidjs.com) (`@solidjs/vite-plugin`), TanStack Solid Router v2, Alchemy v2 on Cloudflare Workers, and a layered pure-CSS design system.

## Tech stack

- **Solid 2** — TSX with fine-grained reactivity, no virtual DOM; native `useHead` for document head tags and `"use server"` server components and functions for data
- **TanStack Solid Router v2** — file-based routing (`@tanstack/solid-router` + `@tanstack/router-plugin`) with typed route paths and search params
- **Vite 8 + Alchemy v2 (`Cloudflare.Website.Vite`)** — streaming-free async SSR on Cloudflare Workers (with local `workerd` + D1 via `alchemy dev`); public pages (`/`, `/curriculum`), `/sitemap.xml`, public CV JSON endpoints, and the CV PDF are cached at the edge with the Cache API
- **Cloudflare D1 and Drizzle** — CV content, CVs, job postings, and auth tables, edited in the private `/admin` and printed to PDF via Cloudflare Browser Rendering
- **Better Auth + GitHub OAuth** — D1-backed sessions via `@better-auth/drizzle-adapter` mounted at `/api/auth/*`, restricted to `ADMIN_GITHUB_USER_ID`
- **Effect v4 (`effect/Schema`)** — validates the environment and every external input, and powers typed server effects and error handling
- **Pure CSS design system (`@christophstach/ui`)** — `@layer reset, tokens, base, components, utilities;` in `packages/ui/src/styles/`, shared Tabler SVG icons, admin-only styles split into `admin.css`, and a CSS Module per component
- **Dark mode** — a `color-mode` cookie resolved by an inline nonce-gated head script before first paint so SSR stays cookie-independent for shared caching; semantic token overrides on `.dark`
- **Fontsource** — self-hosted IBM Plex Sans and JetBrains Mono (latin + latin-ext subsets in static weights)
- **TypeScript 7 (`@effect/tsgo`), oxlint (type-aware, `--deny-warnings`) / oxfmt, Vitest 5** — typechecking, linting, formatting, unit tests, and automated `axe-core` route accessibility tests

## Development

```bash
pnpm install
cp .env.example .env   # optional locally; /auth/dev signs in without GitHub OAuth
pnpm dev               # starts alchemy dev (local workerd + D1 with auto-applied migrations)
```

## Other scripts

```bash
pnpm check          # format:check, lint, typecheck, test, and build
pnpm build          # production build of apps/web to apps/web/dist
pnpm preview        # preview the production build
pnpm test           # Vitest 5 unit, component, and axe-core route tests
pnpm lint           # oxlint with type-aware rules (--deny-warnings)
pnpm lint:fix       # oxlint with automatic fixes
pnpm format         # oxfmt
pnpm format:check   # check formatting without writing files
pnpm typecheck      # tsc (TypeScript 7) across all workspace packages
pnpm a11y           # axe-core WCAG 2.1 AA browser audit across light/dark and desktop/mobile
pnpm db:generate    # generate a migration after changing apps/web/server/db/schema.ts
```

## Cloudflare deployment

Use the pinned Node (`.node-version`) and pnpm (`packageManager`) versions. `alchemy dev`
and `alchemy deploy` apply D1 migrations from `apps/web/server/db/migrations` automatically.
Migrations create the schema only; populate sample content before checking public CV pages
or running the browser accessibility audit.

The Effect stack in `infra/src/alchemy.run.ts` manages a Worker (`Cloudflare.Website.Vite`),
static assets, Browser Rendering, Workers AI, and D1 per stage. Alchemy stores local dev
state in `.alchemy/` and remote deployment state in Cloudflare (`Cloudflare.state()`). Keep
remote state across runs. Pull requests run CI checks; pushes to `main` verify and deploy to
`staging.christophstach.dev` automatically. Trigger the **Deploy** workflow manually with
`stage=production` to deploy to `christophstach.dev`.

Configure the `staging` and `production` GitHub environments independently.

| Kind      | Names                                                                                                                                     |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Variables | `CLOUDFLARE_ZONE_ID` (the `.dev` zone), `ADMIN_GITHUB_USER_ID`, `ADMIN_GITHUB_OAUTH_CLIENT_ID`                                            |
| Secrets   | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `CACHE_PURGE_TOKEN`, `SESSION_SECRET`, `CRON_SECRET`, `ADMIN_GITHUB_OAUTH_CLIENT_SECRET` |
| Optional  | `JOB_SCORE_MODEL` variable (defaults to `@cf/google/gemma-4-26b-a4b-it` via the Workers AI binding; no API key required)                  |

Create distinct GitHub OAuth apps with callback URLs ending in `/api/auth/callback/github` on
each HTTPS origin (e.g. `https://christophstach.dev/api/auth/callback/github` and
`https://staging.christophstach.dev/api/auth/callback/github`). Generate independent random
session and cron secrets. Grant deployment access for the Alchemy state store, Workers, D1,
custom domains, DNS, and Single Redirects. Scope the runtime purge token to cache purge on
the `.dev` zone only.
