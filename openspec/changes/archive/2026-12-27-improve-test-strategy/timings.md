# Test timings

Three runs each, before and after the change, on 2026-12-27. Node 24.12.0, Vitest 5.1.2, one CPU
core, one worker, a warm transform cache, the three packages one after the other. "Before" is the
working tree just before this change, not the original commit.

- **Focused**: the 13 files (156 tests) that are the unit projects now, given by path.
- **Unit**: the same tests through `pnpm test:unit`'s project.
- **Full**: everything `pnpm test` runs, 616 tests in 44 files.

## Totals

| Run       | Load, start → end | Wall    | User CPU |
| --------- | ----------------- | ------- | -------- |
| Before    |                   |         |          |
| Focused 1 | 2.9 → 5.7         | 63.0 s  | 12.2 s   |
| Focused 2 | 5.7 → 6.1         | 66.5 s  | 12.1 s   |
| Focused 3 | 6.1 → 6.4         | 69.9 s  | 12.4 s   |
| Full 1    | 6.1 → 5.9         | 384.1 s | 81.0 s   |
| Full 2    | 5.9 → 5.7         | 355.1 s | 78.2 s   |
| Full 3    | 5.7 → 2.5         | 117.1 s | 71.4 s   |
| After     |                   |         |          |
| Focused 1 | 2.8 → 2.5         | 12.2 s  | 10.0 s   |
| Focused 2 | 2.5 → 2.7         | 15.3 s  | 10.0 s   |
| Focused 3 | 2.7 → 3.0         | 14.4 s  | 10.0 s   |
| Unit 1    | 3.0 → 2.5         | 12.0 s  | 9.7 s    |
| Unit 2    | 2.5 → 2.5         | 14.5 s  | 10.0 s   |
| Unit 3    | 2.5 → 2.2         | 11.9 s  | 9.8 s    |
| Full 1    | 2.2 → 2.4         | 81.4 s  | 65.3 s   |
| Full 2    | 2.4 → 1.6         | 82.0 s  | 65.8 s   |
| Full 3    | 1.6 → 1.8         | 80.4 s  | 64.7 s   |

**The wall times before and after aren't comparable.** Other projects used the machine during the
"before" runs, and hardly during the "after" runs. The user CPU time is the better measure, though
it also grows a little under load. The nearest pair is full run 3 before and after: 71.4 s of CPU
became 65 s, about 9 %. The focused files went from about 12.2 s to 10.0 s, about 18 %.

The three runs before are also not comparable with each other in wall time (117 s to 384 s for the
same tests), only in CPU time.

## Where the time goes

Seconds of a full run, summed over the files; before is run 3, the least disturbed one.

| Package   | Run    | Startup | Environment | Setup | Import | Tests |
| --------- | ------ | ------- | ----------- | ----- | ------ | ----- |
| contracts | before | 0.6     | 0           | 0     | 2.9    | 10.7  |
| contracts | after  | 0.5     | 0           | 0     | 2.3    | 1.2   |
| api       | before | 0.6     | 0           | 0     | 30.3   | 13.8  |
| api       | after  | 0.5     | 0           | 0     | 20.2   | 10.3  |
| web       | before | 2.8     | 6.1         | 1.8   | 16.1   | 17.7  |
| web       | after  | 2.6     | 5.7         | 1.8   | 14.3   | 11.8  |

The slowest files (import and tests):

| File                           | Before | After | Why                                                   |
| ------------------------------ | ------ | ----- | ----------------------------------------------------- |
| contracts `operations.test.ts` | 5.2 s  | 1.2 s | parsed all of `apps/web` in each test; now once       |
| contracts `telemetry.test.ts`  | 4.9 s  | 0.8 s | waited two real seconds twice; now a fake clock       |
| web `telemetry.test.ts`        | 6.5 s  | 2.5 s | the same                                              |
| web `edge-cache.test.ts`       | 4.9 s  | 5.5 s | builds the site's server modules; within the noise    |
| api `applications.test.ts`     | 6.1 s  | 2.7 s | nothing changed: the first file pays the shared start |
| api `telemetry.test.ts`        | 3.8 s  | 5.3 s | the first file now; one test waits 1.9 s for real     |

No file got slower by itself: in the API, whichever file runs first pays about 2 s more, and that
moved from `applications` to `telemetry`.

## The timeouts under load

`operations`, `routes.a11y` and `print` passed Vitest's 5 s when other projects used the machine.
The first repeated its work and waited, and is fixed. The other two load the route or the PDF
reader in their first test: 0.3 to 0.5 s alone, and five to eight times that when the machine is
busy. Hence 30 s for integration and DOM tests; a real hang still fails. Unit tests keep 5 s.
With this, one full run passed at a load of 5 to 5.7.

## The browser journey

New, so without a "before": 71 s from the build to the last step (75 s with its cleanup), 38 s of
CPU, of which the build takes 32 s and starting the Workers 25 s.

## What each layer covers

The names of all tests were compared before and after: the same 616 in the same 44 files, each
collected once. `pnpm check` still runs all of them.

| Behaviour                  | Unit      | Integration                                    | DOM                             | Journey                            |
| -------------------------- | --------- | ---------------------------------------------- | ------------------------------- | ---------------------------------- |
| Anonymous admin request    |           | `private-api`, `auth`                          |                                 | redirect in the browser            |
| Sign-in, session, sign-out | `cookies` | `auth`, `better-auth`, GitHub in `private-api` |                                 | `/auth/dev`, sign-out, cookie gone |
| Saving content             |           | `cv`, `stored-data`, `d1` on SQLite            | `admin-editor`, `queries`       | on local D1, after a reload        |
| Cached page and its nonce  |           | `edge-cache`, with a stand-in cache            |                                 | in `workerd`, under a real CSP     |
| Hydration and links        |           | `seo`                                          | `router-hydration`, `nav-links` | on the production build            |
| Accessibility              |           |                                                | `routes.a11y` (axe-core)        |                                    |
| Printing                   |           | `print`, with a stand-in browser               |                                 | not covered                        |
