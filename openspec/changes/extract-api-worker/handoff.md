# Handoff: after 1.1 to 2.2

What stands, and what the agents of 2.x and 3.x need to know. "Tested" means a test in
`packages/contracts/tests` or `apps/api/tests` holds it; "suggested" means nobody ran it yet.

## What stands

- `packages/contracts` (source only; imports nothing but Effect, tested):
  - `src/data/*`: the types and lists that were in `apps/web/src/data`. The old files re-export
    them. `printed-cv.ts` and `ats-board.ts` came out of `src/lib/cv.ts` and `src/lib/ats-board.ts`.
  - `src/schemas/{fields,bodies,answers}.ts`: request bodies, and every answer.
  - `src/errors.ts`: one class per status, the plain-text variants (`…Text`) for endpoints that
    fail in text, and `AdmissionError` for the site's own refusals.
  - `src/api/*`: the groups `publicData`, `publicDocuments`, `auth`, `adminReads`, `adminWrites`,
    `adminDocuments`, `collectors`, `schedule` (together `Api`), and `site` (`SiteApi`: robots.txt
    and `/about-me`, which stay in web).
  - `src/client.ts`: `makeApiClient({ baseUrl, fetch })` and `runCall`.
  - `tools/`: the operation inventory. `pnpm check:operations`; add `--list` to
    `node packages/contracts/tools/check-operations.ts` to print it.
- `packages/contracts/src/lib/*`: the pure helpers both sides use (`posting`, `company`, `cover-letter`,
  `cv`, `ats-board`, `site`, `stage`, `paths`, `cookies`, `public-cache`). The old files re-export them.
- `apps/api`: a Worker with the shared services (2.1), sign-in, sessions and the profile (2.2). It has
  no `scheduled`, and nothing deploys it. See "After 2.1 and 2.2".
- Web behaves as before. It runs the moved services in its own process, through shims.

## After 2.1 and 2.2

### Where things are, below `apps/api`

| Path                                         | What                                                                                                                                           |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `server/db/**`                               | Schema, four migrations, snapshots. SQL and snapshots are byte for byte the old ones; only type imports in `schema.ts` changed.                |
| `src/{bindings,env,db}.ts`                   | As they were. `env` also knows `WEB_BUILD_ID`.                                                                                                 |
| `src/deployment.ts`                          | `Deployment` (`dev`, `webBuild`) and `AfterResponse` (`waitUntil`, or undefined): all a service may know of where it runs.                     |
| `src/deployment-live.ts`                     | `Deployment` from the API's bindings. Dies without `WEB_BUILD_ID`.                                                                             |
| `src/effect/**`                              | `db.ts`, `errors.ts`, `schema.ts`, `services.ts` (`AppServices`, what services may require). The runners and `toHttpError` stay in web.        |
| `src/contract-errors.ts`                     | `toContract`: a service's failure as the contract has it. Handlers end with `Effect.mapError(toContract)`.                                     |
| `src/input.ts`                               | `decodeBodyEffect`, `readJsonEffect`, `requireSlugEffect`, `requireUniqueEffect`. Field schemas are in `contracts/schemas/fields`.             |
| `src/stored/*.ts`                            | `stored`, one per area: `cv`, `applications` (also letters, companies, postings), `collectors`, `jobs`. Built on the contract's schemas.       |
| `src/request.ts`                             | `currentRequest`: the visitor's web `Request`, public URL included.                                                                            |
| `src/auth/**`                                | `better-auth.ts`, `session.ts`, `owner.ts` (`requireOwnerEffect`), `sign-in.ts` (whole answers), `guard.ts` (session middleware), `routes.ts`. |
| `src/profile/**`                             | The profile's store and its two endpoints. **The pattern to copy** for `routes.ts`.                                                            |
| `src/print/{purge,inputs}.ts`                | The purge half of the edge cache, and what a page check depends on.                                                                            |
| `src/cv/public-paths.ts`                     | Which public paths a write renews.                                                                                                             |
| `src/api.ts`                                 | Puts the areas' routes together; `makeApi(services)` is the whole API as a function, for the Worker and the tests.                             |
| `src/{cv,applications,collectors}/routes.ts` | Empty areas for 2.3, 2.4 and 2.5, already wired in `api.ts`.                                                                                   |
| `tests/fixtures/local-d1.ts`                 | The migrated SQLite database, used by web's tests too. `tests/fixtures/env.ts`: settings.                                                      |

An area is an `HttpApi` of its own (own id) holding its endpoints of the contract's groups, so two
areas can both have an `adminReads`. `tests/worker.test.ts` fails when two areas answer the same
operation or one isn't in the contract; after 2.5 its last check should become `toEqual`.

### File split for 2.3 and 2.4 in parallel

Dependencies run one way: 2.4 needs `cvs.ts` and the PDF renderer of 2.3, 2.3 needs nothing of 2.4.
For that the sent copies go to 2.4, with all their endpoints; the words "immutable sent copies" in
2.3's line are proven there.

|                  | 2.3                                                                                                                                                      | 2.4                                                                                                                                                                                    |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owns in the API  | `src/cv/**`, `src/print/**`, `stored/cv.ts`                                                                                                              | `src/applications/**`, `src/companies/**`, `src/postings/**`, `stored/applications.ts`                                                                                                 |
| Moves from web   | `projects`, `cv-content`, `cvs`, `cv-pdf`, `pdf-pages`, `admin-cvs`, and `project-body`, `cv-body`, `cv-content-body`                                    | `companies`, `postings`, `job-search`, `applications`, `cover-letters`, `sent-copies`, `admin-applications`, `admin-letters`, and `application-body`, `cover-letter-body`, `job-terms` |
| Endpoints        | `publicData.*`, `publicDocuments.*`, `adminReads.{cvs,content,projects,cvPrint}`, `adminWrites.{entries,skill groups,projects,CVs}`, `adminDocuments.cv` | `adminReads.{applications,coverLetters,postings,companies,jobSearch,letterPrint,sentCv,sentLetter}`, `adminWrites` for those, `adminDocuments` for the letter and the sent copies      |
| First step       | `projects`, `cv-content`, `cvs`, then `cv-pdf` and `pdf-pages`: 2.4 waits for them                                                                       | `companies`, `postings`, `job-search`, which need nothing of 2.3; then `applications`, `cover-letters`, `sent-copies`, and the letter's page check last                                |
| Tests in the API | `tests/cv.test.ts`, `tests/print.test.ts`                                                                                                                | `tests/applications.test.ts`, `tests/postings.test.ts`                                                                                                                                 |

- Left for 2.5, because they call `company-check`, `posting-score`, `ad-texts` or the collectors, which
  are still in web, and the API can't import web: `addPosting`, `savePosting`, `createCompany`,
  `checkCompany`, `scorePosting`, `scorePostings`, `adminReads.jobSearch` (`scoreModel`),
  `adminReads.collectors` and all collector writes. If 2.4 wants `jobSearch`, move `scoreModel` out of
  `posting-score.ts` first. Their stores move in 2.4 all the same.
- `postings.ts` takes the type `FoundPosting` from `collectors/types.ts`: 2.4 moves that interface to
  `src/postings/found.ts` and lets the old file re-export it.
- `currentBuild()` ends with `cvs.ts`: both use `(yield* Deployment).webBuild`. `import.meta.env.DEV` in
  `cv-pdf.ts` becomes `(yield* Deployment).dev`.
- Files both touch, each only its own lines: `apps/web/tests/contract-parity.test.ts` (take out your own
  pairs), this file, `tasks.md`. Neither needs `api.ts`, `package.json`, the lockfile or `infra`: the PDF
  packages are already dependencies of the API.

### Traps found

- **Mocks.** A service in the API imports its own `./env.ts`, not web's shim. Mock the API's file,
  `vi.mock("@christophstach/api/env", …)`; mocking `../src/server/env` changes nothing there. This goes for
  each module you move: `background-work.test.ts` mocks `cv-pdf`, `pdf-pages` and `session` by their web path.
- **No `server-only` in the API**; the package doesn't resolve it. The shim has it, and
  `apps/web/tests/api-shims.test.ts` fails for a file outside `src/server` that imports the API.
- `deployment.ts` must not import `env.ts`: web loads it everywhere, and `cloudflare:workers` isn't there in
  every test. The same for `effect/errors.ts` and the contract's index, which brings all of HttpApi along.
- Services in a handler are provided per request: `HttpRouter.provideRequest`, not `Layer.provide`.
- Better Auth checks no origin when it finds itself in a test. `tests/auth.test.ts` turns that off
  (`NODE_ENV`, `TEST`); without it a sign-out from another site looks accepted.
- `POST /api/auth/sign-out` in the API clears the cookies itself where Better Auth fails (500). Today's
  path through web hands on the 500; the sign-out server function already behaved like the API.
- A `githubCallback` or `signInError` address that repeats a query parameter is a 400 from the contract
  before Better Auth sees it. GitHub never sends one.
- The generic `Worker` in Alchemy has a URL in dev. That is how the API was tried in `workerd`: in a copy
  of the repository, with a second Worker in the stack file, `DB` and `WEB_BUILD_ID`. A copy needs its own
  `pnpm install`; with a symlinked `node_modules` pnpm rewrites the original's links.
- The first `pnpm dev` with a cold Vite cache answers pages with 500 for some 20 seconds while it finds
  dependencies. The tree before 2.1 did the same.
- `vite build` in web now bundles `better-auth`, which resolves only from the API's folder. That is only
  that build's output; the deployed Worker always bundled everything. The client's JavaScript grew by 355 bytes.

### Still open for 3.1

- `WEB_BUILD_ID` has to equal web's `BUILD_ID`, which `apps/web/vite.config.ts` makes from `GITHUB_SHA` or
  the clock. The stack has to choose the id once and give it to both.
- Take the two `apps/api` lines out of web's `memo.include` in 3.2, with the shims.

## Order, and what goes where

Paths are below `apps/web/src/server/` on the left and `apps/api/src/` on the right.

| Task     | Move                                                                                                                                                                              | To                                         | Note                                                                                             |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| 2.1 done | `apps/web/server/db/**`, `drizzle.config.ts`, `tools/db-generate.ts`                                                                                                              | `apps/api/server/db`, `apps/api/tools`     | Byte for byte. See "Database".                                                                   |
| 2.1 done | `bindings.ts`, `env.ts` (split), `db.ts`, `effect/**`, `stored.ts`, `retry.ts`, `background-jobs.ts`                                                                              | same names                                 | Everything else needs these.                                                                     |
| 2.2 done | `better-auth.ts`, `session.ts`, `auth.ts`, `sign-out.ts`, `api/auth.ts`                                                                                                           | `auth/`                                    | Session lookup first, then the `auth` group.                                                     |
| 2.3      | `cv-content.ts`, `projects.ts`, `cvs.ts`, `sent-copies.ts`, `page-check-inputs.ts`, `cv-public-paths.ts`                                                                          | `cv/`                                      |                                                                                                  |
| 2.3      | `cv-pdf.ts`, `pdf-pages.ts`, `admin-cvs.ts`, the purge half of `edge-cache.ts`                                                                                                    | `print/`                                   | See "Print".                                                                                     |
| 2.3, 2.4 | `admin-read.ts`, `admin-write.ts`                                                                                                                                                 | split over the groups' handlers            | Most of it is the session check and body decoding the contract now does.                         |
| 2.4      | `applications.ts`, `admin-applications.ts`, `cover-letters.ts`, `admin-letters.ts`, `companies.ts`, `admin-companies.ts`, `postings.ts`, `admin-postings.ts`, `job-search.ts`     | `applications/`, `companies/`, `postings/` | `cover-letters.ts` needs `cvs.ts` (2.3). Reads used by `sent-copies.ts` may have to come in 2.3. |
| 2.5      | `collector-store.ts`, `collectors/**`, `ad-texts.ts`, `company-check.ts`, `company-facts/**`, `posting-score.ts`, `page-check-job.ts`, `scheduled-page-checks.ts`, `api/admin.ts` | `collectors/`, `enrichment/`, `schedule/`  | The web `scheduled` goes in the same deploy as the API's arrives.                                |
| delete   | `*-body.ts`, `job-terms.ts`, the schemas in `input.ts`, `admin-*.ts` and `collectors/ats/index.ts`                                                                                | contracts have them                        | See "Two copies".                                                                                |
| stays    | `request-admission.ts`, `csp.ts`, `page-template.ts`, the read half of `edge-cache.ts`, `api/router.ts` (as forwarder), `handleRobotsTxt`, `src/middleware.ts`                    | web                                        |                                                                                                  |

The pure helpers are in `packages/contracts/src/lib/` (done). `lib/posting-score-answer.ts` has no user
outside the server and goes to the API in 2.5.

### Keeping every step green

Web still runs the services in its own process until 3.2. Suggested: move a service to `apps/api`,
export it from that package, and leave a web file that is `import "server-only"` plus a re-export.
There is then one copy, web's tests keep running against it, and 3.2 deletes the shims. For that a
moved service must not know which Worker it is in. Four things tie a service to web (use `Deployment`,
`AfterResponse` and `currentRequest` instead):

- `getRequestEvent()` and `respond()` from `@solidjs/web`: `auth.ts`, `admin-write.ts`,
  `sign-out.ts`, `posting-score.ts`. Take the request as an argument or an Effect service; web
  provides the event's, the API `HttpServerRequest`.
- `markSafeError` in `http.ts` / `toHttpError`: only web's edge needs it.
- `BUILD_ID`: `cvs.ts` (`currentBuild`, used by the letters and both page checks) and `edge-cache.ts`.
  Must be web's build, not the API's. See "Build identity".
- `import.meta.env.DEV`: `cv-pdf.ts`, `api/auth.ts`. In the API take it from `APP_STAGE`.

`request.waitUntil` (`scoreSoonEffect`) is found by looking at the request object; behind the binding
it isn't there. Pass the API's `ctx.waitUntil` in, or new postings are scored inside the response.

### Two copies until then

The contract's body schemas are copies of web's, because those files had another owner.
`apps/web/tests/contract-parity.test.ts` feeds both the same valid and broken bodies and compares
values and messages. Whoever moves a service imports the contract's schema, deletes web's and takes
the pair out of that test. The rules that span fields are still only in the `parse…Effect`
functions and must move along: unique ids (bullets, skill groups, contacts, events), dropping
contacts without a name, sorting events, and the defaults (name from organization or title, empty note).

## Handlers

- `HttpApiBuilder.group` wants every endpoint of its group, and `HttpApiBuilder.layer` dies if a
  group has no handlers. To go group by group, build a smaller API with the same id and grow it:
  `HttpApi.make("api").add(PublicData).add(Auth).middleware(SchemaFailures)`. For part of a group:
  `HttpApiGroup.make("adminReads").add(AdminReads.endpoints.cvs)`, as `apps/api/tests/contract.test.ts` does.
- Always add `SchemaFailuresLive`. Without it a wrong body is a defect.
- Middleware runs before the request is decoded: no session is a 401, also with a broken body
  (tested). `collectors.push` has no such middleware, so use `handleRaw` and check the secret first;
  otherwise a sender without the secret learns from a 400 that the collector exists (tested).
- An answer that doesn't fit its schema becomes a 500 without details, logged by place only (tested).
  A 500 after a port usually means `src/schemas/answers.ts` and the service disagree.
- Error map from `effect/errors.ts`: BadRequest, Unauthorized, Forbidden, NotFound and Conflict keep
  their name; ServiceUnavailable is `UnavailableError` (503); Database, PdfRender and Config are
  `InternalError` (500); ExternalFetch and AiScoring are `UpstreamError` (502). A failure an
  endpoint doesn't declare is a type error in its handler. Then check what the service really does
  before adding it; the lists were read off the code, not off a run.
- `HEAD` is answered from `GET` handlers (tested).
- `getAppRuntime()` is one runtime per isolate. Bindings must be read per request or from
  `cloudflare:workers`, not captured from the first request.

## Better Auth, cookies, redirects

- `createAuth(db, baseURL)` is built per request from the request's origin. That origin decides
  `Secure` and the `__Secure-` prefix, the callback URL and the trusted origins. The forwarded
  request must keep the public URL: `binding.fetch(new Request(request.url, …))`, never an internal
  hostname. Otherwise signed-in sessions stop being read.
- The adapter hands Better Auth the raw request and passes its `Response` on
  (`HttpServerResponse.fromWeb`). Two `Set-Cookie` headers survive that byte for byte (tested).
  Never rebuild an answer from `Object.fromEntries(headers)` or `headers.get("set-cookie")`.
- A schema's `Headers` hold one value per name, so cookies are not in the contract. Endpoints that set
  them carry the `SetsCookies` annotation; `OPERATIONS` lists it.
- `clearSessionEffect` writes clearing cookies itself when Better Auth can't. `auth.signOut` must keep that.
- Forward with `redirect: "manual"`. `fetch` follows redirects by default and the browser would never
  see GitHub's address or the state cookie. The typed client needs the same for 3xx endpoints.
- `/auth/dev` answers 404 outside the dev stage. Keep its local hostname check too; it works on the public URL.
- Better Auth also answers paths nothing here uses (`UNUSED_AUTH_PATHS`; a test compares them and the
  declared ones with the installed version). Open decision for 2.2: suggested is a 404 for them, which
  is a small change of behaviour. `/api/auth/get-session` is among them. (Decided: they keep answering.)
- `GET /api/admin/session` is for the site's page guard only (`CallerOf` is `"site"`). It answers null
  for another account too. The forwarder must refuse it from outside, and take only operations whose
  `caller` is `browser` or `machine`. Strip every internal header a client sent before adding ours.
- Every `adminReads`, `adminWrites` and `adminDocuments` endpoint has the session middleware in the
  contract. The guard in web saves a render, it protects nothing.

## Streams and private answers

- PDFs are `StreamUint8Array` with their headers. The Effect client doesn't check the content type of a
  lone stream, so the header is a literal in the schema: a login page is no PDF (tested).
- `PrivatePdf` demands `cache-control: private, no-store`; an answer without it is refused (tested).
- Forward bodies as streams. Admission limits the size and may already have read the body;
  use the request it returns, not the original.

## Print

- Chrome opens a page of the site, so `renderPdfEffect` needs the public origin (it takes it from
  `request.url`), and the API calls web, which calls the API for the page's data. The nested call must
  be a read, never another print. `response.url()` must stay equal to the address asked for: that is
  how a redirect to the login page is noticed.
- It copies only the session cookies (`better-auth.session_token`, with and without `__Secure-`) and a light
  `color-mode`. Keep that list short. The scheduled job seals a session for its own Chrome.
- One Chrome at a time per instance: the lock belongs to the Worker that has `BROWSER`.
- `cvPdfEffect` reads web's Cache API for the primary CV. The cache is web's: let web look first and ask
  the API only on a miss.
- Locally `puppeteer-core` starts the installed Chrome from inside the dev server. In 2.3 check that this
  still works in the API's `workerd`; if not, that is a finding, not something to fake.

## Build identity and purging

`page_fills` and the public cache keys hold web's `BUILD_ID`. The API has to purge and compare with
that one. Pass it as a binding of the deployment (one build id for both Workers) or over the service
binding, checked against the deployed value; never from a query or a header a browser can set. The
zone purge (`CLOUDFLARE_ZONE_ID`, `CACHE_PURGE_TOKEN`) moves to the API; reading and filling stay in web.

## Database

- Migrations and snapshots pair up by position and name (`tools/db-generate.ts`), and tests pin the
  SHA-256 of the first three. Move, don't regenerate. There are four now; `0003_background_jobs.sql` is new.
- In `infra/src/alchemy.run.ts` only the `migrations` path changes. The logical id `Database` and the name
  `christophstach-website-db{suffix}` stay, or a new empty database is created.
- Paths to change with it: web's `package.json` script and drizzle dependencies, root `db:generate`,
  `tests/d1.test.ts`, `tests/admission-credentials.test.ts`, `tests/fixtures/local-d1.ts`, README, AGENTS.md.

## Infra, for 3.1

- Web's `memo.include` lists only `../../packages/ui/src/**`. Add `../../packages/contracts/src/**`
  **before the next deploy**, or a change there alone doesn't rebuild web.
- To the API: `DB`, `AI`, `BROWSER`, `SESSION_SECRET`, `GITHUB_*`, `ADMIN_GITHUB_USER_ID`, `CRON_SECRET`,
  `CLOUDFLARE_ZONE_ID`, `CACHE_PURGE_TOKEN`, `JOB_SCORE_MODEL`, the crons. Web keeps `APP_STAGE`, the
  `LIMIT_*` bindings and the service binding. No domain and `workersDev: false` for the API.
- `apps/api/src/worker.ts` gets `scheduled` in the same release in which web's `crons` empties.

## Web, for 3.2

- `src/lib/query.ts` ends the session on an error whose `status` is 401 or 403. The contract's errors
  have `status`. `AdmissionError` has `httpStatus` instead, so a refused origin doesn't sign anyone out (tested).
- The typed client brings Effect's HttpApi and all schemas into the browser bundle, which has none of it
  today. Measure `apps/web/dist/client` before choosing between it in the browser and a thin
  same-origin call per operation.
- Leave out unset fields; the schemas use `optionalKey`, so `undefined` isn't sent and isn't accepted.

## The coverage check

It reads web's source for server functions, client requests, links to endpoints, and the router's paths,
and fails for one that has no operation. New server functions go into `tools/server-functions.ts`. An
entry whose function is gone fails too, so 3.2 shrinks that map. It compares paths, not methods, and
requests only where it can read the address; an address it can't read fails.

## Lint

`effecttsgo/unstable-api-usage` is off for `apps/api` and `packages/contracts` in `.oxlintrc.json`: Effect marks
all of HttpApi unstable. Effect is pinned to an exact version; read its changelog before an update.

## Decisions by the coordinator

- Unused Better Auth paths (`UNUSED_AUTH_PATHS`, e.g. `/api/auth/get-session`) keep answering as
  they do today: the auth adapter forwards every `/api/auth/*` path. Closing them would be its own change.
- Web's `memo.include` already lists `packages/contracts/src/**`; add `apps/api/src/**` there while web
  still runs services through re-export shims, and take it out again in 3.2.

## After 2.3

Below `apps/api/src`; web keeps shims, session checks and decoding.

| Path                                   | What                                                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `cv/{projects,cv-content,cvs}.ts`      | The stores, as they were. `cvs.ts` takes the build from `Deployment`.                                         |
| `cv/bodies.ts`                         | From a decoded body to what is stored: the address's id, defaults, ids used twice.                            |
| `cv/publish.ts`                        | The writes that reach public pages: store, then purge. Web's `admin-write.ts` and `admin-cvs.ts` call it too. |
| `cv/{sitemap,routes}.ts`               | The sitemap's text; every endpoint of the split's table.                                                      |
| `print/{cv-pdf,pdf-pages,cv-pages}.ts` | Chrome, measuring, and the admin's prints and page checks of a CV.                                            |
| `print/answers.ts`                     | `publicPdf` and `privatePdf`, the answers with their headers.                                                 |

- **Local printing.** `puppeteer-core` can't start Chrome from the API's `workerd`: it has no access to the machine's
  files ("Browser was not found at the configured executablePath"). Web's dev server is `workerd` too and answered 503.
  `alchemy dev` serves the `BROWSER` binding with a real Chrome of its own, so `cv-pdf.ts` now uses the binding everywhere
  and its `puppeteer-core` branch is gone; with a runtime flag instead of `import.meta.env.DEV`, that package would also
  have gone into the deployed Workers.
- Tried so in `workerd`, web and API in one stack, asked with the site's `Host`: the public and a private PDF, page checks
  of the primary and another CV, and a trial layout. Chrome came through web, whose services still ran in web itself:
  the call back into the API (3.3) is not tried.
- **Not on Linux ARM.** Alchemy downloads an x64 Chrome there, which doesn't start: a 503. The trial put Playwright's
  Chromium in its place, in a cache of its own (`XDG_CACHE_HOME`).
- One of some 15 page checks in that trial answered 401 with a valid session, after 16 s on the busy machine; ten more in a
  row didn't. The cause wasn't found. `readSessionEffect` takes any database failure for "not signed in", which may be it.
- Left over: `CV_PDF_CHROME_PATH` in `env.ts`, `.env.example` and AGENTS.md, and `puppeteer-core` in the API's
  `package.json`. Web still needs the package for `tools/a11y.ts`.
- Page checks of the primary CV look for the public PDF through `CachedPublicPdf`, which web provides. In the API it finds
  nothing and prints.
- **Changed answers.** A stored CV that picks what isn't there is a 500 in the API, as the contract has it; web says 400. The
  writes keep it from happening.
- `adminReads` has no endpoint for a single entry or project; web's `entry` and `project` in `admin-write.ts` have no caller.
- "Immutable sent copies" in 2.3's line is 2.4's test in `applications.test.ts`.

## After 2.4

Below `apps/api/src`; web's old files re-export the stores, and its `admin-*.ts` keep only the session
check, the decoding and the call.

| Path                                            | What                                                                                                                  |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `companies/companies.ts`                        | The store. `startCompanyEffect(name)` finds a free id; `createCompany` in 2.5 is that plus the company check.         |
| `postings/{postings,found,job-search,apply}.ts` | The stores, the interface `FoundPosting`, and the application made from a posting.                                    |
| `postings/score-model.ts`                       | `scoreModel()`, out of web's `posting-score.ts`, so `adminReads.jobSearch` is served already.                         |
| `applications/{applications,cover-letters}.ts`  | The stores.                                                                                                           |
| `applications/history.ts`                       | `toApplicationEffect` (the rules across fields: unique ids, nameless contacts, order of events) and the next step.    |
| `applications/sent-copies.ts`                   | Freezing and reading the copies.                                                                                      |
| `applications/letter-pages.ts`, `documents.ts`  | The letter's page check (`letterPagesEffect(request, …)`, also for the schedule) and the three PDFs with their names. |
| `applications/routes.ts`                        | All endpoints of the area, companies and postings included.                                                           |
| `tests/fixtures/admin-client.ts`                | `signIn(sqlite)`, `asOwner(method, path, body)`, `asAnyone(…)`: the whole API over HTTP. The test mocks the bindings. |

Waiting for 2.5, since they call the company check, the scoring, the ad texts or a collector, still in web:

- `adminWrites`: `createCompany`, `checkCompany`, `addPosting`, `savePosting`, `scorePosting`, `scorePostings`,
  and `createCollector`, `updateCollector`, `deleteCollector`, `runCollector`, `renewCollectorSecret`,
  `rereadCollector`.
- `adminReads.collectors`, and the groups `collectors` and `schedule`.
- `savePosting` is `savePostingEffect` plus `checkCompaniesQuietlyEffect`. Don't serve it without the
  check: the company's facts would go stale without a trace.

Good to know:

- Tests that play Chrome mock `@christophstach/api/print/cv-pdf` and `…/print/pdf-pages`, no longer web's
  shims (`background-work.test.ts` does): the letters' page check imports the API's files.
- A sent copy is written by `markSentEffect` alone. `sent` isn't in the application's body schema, so a
  body that carries one is saved without it. `tests/applications.test.ts` changes the profile, content, CV,
  letter and application, deletes the originals and compares the stored column byte for byte.
- `contract-parity.test.ts` has only the board and the two collector bodies left; it goes with 2.5.
- "Local D1" in the tests is `tests/fixtures/local-d1.ts`: the real migrations in Node's SQLite, not `workerd`.
- Two comments still name web's deleted `job-terms.ts` (`server/db/schema.ts`, AGENTS.md): the rules are in
  `packages/contracts/src/schemas/fields.ts`. For 3.4.

## After 2.5

Below `apps/api/src`. No service is left in web; what is there are shims, session checks and decoding.

| Path                                                   | What                                                                                                                                  |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `collectors/{index,types,url,text,salary,…}.ts`        | The readers, `ats/**` included. The unused throwing `read` beside each `readEffect` is gone.                                          |
| `collectors/collector-store.ts`                        | Rows, secrets, runs, and `receiveEffect(id, request)`: secret first, then the body.                                                   |
| `collectors/routes.ts`                                 | The twelve writes, `adminReads.collectors`, and the groups `collectors` and `schedule`.                                               |
| `enrichment/{ad-texts,company-check,posting-score}.ts` | As they were, with `company-facts/**` and `score-answer.ts` (was web's `lib/posting-score-answer.ts`).                                |
| `enrichment/on-demand.ts`                              | What the admin asks for: add by URL, save and check, describe or recheck a company, score one or all. Web's `admin-*.ts` call it too. |
| `schedule/page-check-job.ts`                           | The job, behind `CRON_SECRET`.                                                                                                        |
| `schedule/scheduled-page-checks.ts`                    | What a cron trigger does in either Worker: asks its own `fetch` for the job, with the bearer. Fails loudly without `CRON_SECRET`.     |

Web keeps three shims: `collector-store.ts`, `scheduled-page-checks.ts`, and `page-check-job.ts`, which adds the
look into web's cache (`CachedPublicPdf`). The API has no such cache: its job prints the primary CV like any other.

### The schedule: what 3.1 flips

Both Workers have a `scheduled` handler. It runs only where `infra/src/alchemy.run.ts` sets `crons`, and that is web
alone. In one release:

1. Move the line `crons: production ? ["*/15 * * * *"] : []` from `Web` to the API's Worker. Move, not copy:
   `apps/api/tests/worker.test.ts` fails unless the stack says `crons` exactly once.
2. Give the API `CRON_SECRET` with the bindings listed under "Infra, for 3.1" and `WEB_BUILD_ID`. A cron without the
   secret fails and shows in the log; without the build id every request of the API does.
3. Delete `scheduled` in `apps/web/src/worker.ts` and `src/server/scheduled-page-checks.ts`. The endpoint stays:
   web forwards both addresses to the API, bearer untouched.

If web binds the API, the API is deployed first, so for a moment both crons exist. That is harmless: two runs at once
claim each piece of work once, one model call and one print each (tested in `scoring.test.ts`). For a rollback put the line back
and deploy both. The API's own cron passes no `LIMIT_CRON`; that belongs to the public address.

### Good to know

- The API needs `nodejs_compat`: `collectors/url.ts` looks addresses up with `node:dns` before it fetches them.
- `scoreSoonEffect` no longer looks at the request. With `AfterResponse` it works after the answer, with 28 s: Cloudflare
  ends work 30 s after the answer, and a paid call cut off there would stay "uncertain". The ad text search gets the
  first 8 s of it, and no call starts with less than 20 s left; the rest stays due for the schedule. Without
  `AfterResponse`, as in web, the caller waits up to 55 s as before.
- A push, a wrong push and the job answer `cache-control: private, no-store`. Every refused push is the same bytes,
  whether the collector exists, is a board, or the body is broken.
- The forwarder has to hand on the request admission returned: `receiveEffect` reads the body itself, as JSON whatever
  its content type.
- `worker.test.ts` now holds the API to exactly the contract's operations. `contract-parity.test.ts` is gone: no body
  has two schemas any more.
- Moved to `apps/api/tests`: `background-work`, `posting-score`, `url-ssrf` and `scheduled-page-checks`. New there:
  `collectors.test.ts` and `scoring.test.ts` (a mail to a stored score through `worker.ts`, with a model, Chrome and sites
  that are stand-ins).
- Tried in `workerd` with a stand-in model and sites: a push is answered in 0.1 s, its company, ad text and score
  follow through `waitUntil`; `scheduled` runs the job and scores nothing twice. Not tried: a cron trigger fired by
  Cloudflare, Workers AI itself, and the schedule with Chrome.
- AGENTS.md still names the old paths of the collectors, checks, scores, ad texts and the ledger. For 3.4.

## After 3.x

Earlier sections describe the way there; where they disagree, this one holds.

- **Web asks the API in two ways.** `src/server/private-api.ts` has the typed client for server functions and the
  guard; `src/server/api/forward.ts` hands public addresses on. The list comes from the contract: operations with
  `CallerOf` `"site"` (`adminReads`, `adminWrites`, `auth.session`, the page data in `publicData`) have no public address.
- **The typed client stays out of the browser.** Bundled for it, it is 70,674 bytes (gzip) on its own, against 283,530 for
  the whole site's JavaScript. The server functions are the thin same-origin call; the browser's JavaScript is now
  283,911 bytes. So `tools/server-functions.ts` keeps its list instead of shrinking.
- **A refused origin** no longer ends the session: `src/lib/send-server-function.ts`.
- **One build id**, `WEB_BUILD_ID`, a binding on both Workers. It isn't built in, since Alchemy may skip the build.
- **Settings** are read before any resource (`infra/src/settings.ts`). `alchemy plan --stage production` with no settings and no
  network names the missing ones and never asks Cloudflare.
- **The 401 in a page check.** `readSessionEffect` turned every failure into "not signed in", also Better Auth's own 500 when
  a query fails. It is a 503 now (tested for reads, documents and page checks). The one-off itself was never reproduced, so that this was its
  cause is likely, not proven.
- **"Could not load collector."** is one row's `select` failing. 41 pushes against local `workerd`, 40 of them in bursts of five, all
  answered 200. The cause isn't found; `effect/db.ts` now logs a code for every failed query, so the next one says why.
- **A stored CV that picks missing content** is a 400 again, in every print and on the public pages' data.
- **Sign-out left its cookie in the browser**, also before the move: `respond()` was called and not returned. Fixed.
- **Seen in local `workerd`, not caused here:** admin and private print pages log "Hydration completed with n unclaimed
  server-rendered node(s)". The tree before 3.x logs the same 106 for `/admin/cv-print/website`. After a start with a cold
  Vite cache the first pages hang or answer 500 until the dependencies are bundled; the tree before did too.
- Local dev skips the purge, so a purge after a CV edit is tested in `apps/web/tests/edge-cache.test.ts`: the site's middleware,
  the real API Worker and a mocked Cloudflare.
- **Only on a real stage:** Browser Run through both Workers, the trigger moving, and that a rollback deployment deletes the API Worker.
