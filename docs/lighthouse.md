# Lighthouse measurements

Target: 95–100 in every category on each indexable page (`/`, `/curriculum`, `/privacy-policy`).
Measured for the OpenSpec change `complete-seo-structured-data`; the latest series come first.

**The live site meets it: every page has a median of 100 in every category** (2026-12-27). The older
series below were measured on a shared one-core machine, which inflated the blocking time.

## Live site, 2026-12-27

`https://christophstach.dev` at commit 429a633, Lighthouse 13.9.1 with default mobile settings on a
GitHub-hosted `ubuntu-latest` runner, five runs per page (CPU index 2952–3377). Medians in ms:

| Page           | Perf. | A11y | Best pr. | SEO | FCP | LCP | TBT | Speed index | Perf. of each run       |
| -------------- | ----- | ---- | -------- | --- | --- | --- | --- | ----------- | ----------------------- |
| `/`            | 100   | 100  | 100      | 100 | 955 | 955 | 17  | 955         | 82, 99, 100, 100, 100   |
| `/curriculum`  | 100   | 100  | 100      | 100 | 943 | 943 | 24  | 1193        | 99, 100, 100, 100, 100  |
| `/datenschutz` | 100   | 100  | 100      | 100 | 941 | 941 | 10  | 944         | 100, 100, 100, 100, 100 |

The 82 was the runner's very first run, with 753 ms of blocking time. Measure there, or on
another idle machine, not on the development server.

## Series of 2026-12-27

- **Build**: `infra/src/build-site.ts`, as a deployment builds it, from the working tree. "Before"
  has the router's nonce, the hydration fix and the two Workers; "After" adds the changes below.
- **Server**: both Workers in local `workerd`, started as `pnpm test:journey` does, with the
  committed migrations and their seed content in D1. In front of them a small Node server with HTTPS,
  HTTP/2 and brotli (quality 4).
- **Indexing**: Chrome resolves `christophstach.dev` to that server, and the built site's stage is
  set to `production` (the local stack always says `dev`). The pages came without `X-Robots-Tag`,
  and `robots.txt` allowed them. No request reached the live site.
- **Cache**: a new Chrome per run, so a cold browser cache; the edge cache warm (`HIT`) for `/` and
  `/curriculum`. `/datenschutz` isn't edge cached.
- **Lighthouse** as in the first series: 13.9.1, default mobile settings (412×823, simulated
  throttling: 150 ms RTT, 1,638 kbit/s, 4× CPU), Chrome for Testing 161.0.8219.4 (headless shell).
- **Load**: one run after another, each started at a 1-minute load average of 0.89–1.03. No other
  project was busy. The CPU index was 1323–1380 in every run.

### Medians

FCP, LCP, TBT and speed index in ms, transfer size in KiB.

| Series | Page           | Perf. | A11y | Best pr. | SEO | FCP  | LCP  | TBT  | CLS   | Speed index | Size | Requests |
| ------ | -------------- | ----- | ---- | -------- | --- | ---- | ---- | ---- | ----- | ----------- | ---- | -------- |
| Before | `/`            | 81    | 100  | 100      | 100 | 1787 | 1787 | 722  | 0.000 | 1985        | 379  | 57       |
| Before | `/curriculum`  | 74    | 100  | 100      | 100 | 1645 | 2458 | 1249 | 0.000 | 1847        | 278  | 55       |
| Before | `/datenschutz` | 81    | 100  | 100      | 100 | 1431 | 1431 | 741  | 0.000 | 1850        | 278  | 54       |
| After  | `/`            | 81    | 100  | 100      | 100 | 1262 | 1262 | 789  | 0.000 | 1502        | 315  | 33       |
| After  | `/curriculum`  | 77    | 100  | 100      | 100 | 1161 | 1161 | 1160 | 0.000 | 1449        | 277  | 31       |
| After  | `/datenschutz` | 85    | 100  | 100      | 100 | 1194 | 1194 | 596  | 0.000 | 1378        | 277  | 30       |

### What was changed

- **Scripts**: every page loaded 41–43 script files, about 20 of them with 1–2 KiB of one admin route
  each. `codeSplitting` in `apps/web/vite.config.ts` now puts the framework into one file and the
  routes' own small modules into another: 17–19 files. The transfer size stays the same, but the
  unpacked scripts grew from about 335 to 370 KiB, probably because the framework's file
  now also has parts that these pages didn't load before.
- **Portrait**: `/images/hero.webp` was lossless. At quality 90 it has 14 KiB instead of 77, with
  the same 272×288 pixels. `hero.png`, the crawlers' copy, is unchanged.

Full-page screenshots of `/`, `/curriculum`, `/datenschutz`, `/impressum`, `/login` and `/cv-print`
(light and dark, 1280 and 375 pixels wide) are identical before and after, except those of `/`, which has the portrait.

### What doesn't depend on this machine

- **LCP element**: text on every page (a paragraph or the heading), in the HTML and in a preloaded
  font. The portrait is never it.
- **Render-blocking**: 5–6 stylesheets of together 7–8 KiB, requested at once from the HTML's head,
  and no script. Lighthouse finds no unused CSS worth naming.
- **Fonts**: 6–7 files with 131–155 KiB, the largest part of each page. The two that every page
  renders first are preloaded; the other weights load once the CSS is there, the longest chain (HTML,
  stylesheet, font). They don't shift the layout. Fewer weights would be a change of the design.
- **Unused scripts**: about 73 KiB of the framework's 112 KiB run on none of these pages before a click, by
  Lighthouse's count (22 KiB before: it doesn't list what small files waste). Getting rid of them
  means loading less of the framework, not cutting it differently.
- **Caching**: files with a hash in their name for a year, images for a week.

### Blocking time

Traces of three more runs per page on the "After" build, main thread only. "Blocking" applies
Lighthouse's rule (4× CPU, what a task takes beyond 50 ms, after FCP) to the trace's own tasks, once
with the time that passed and once with the CPU time that the thread really got. Medians, in ms:

| Page           | All tasks, passed | All tasks, CPU | Blocking, passed | Blocking, CPU |
| -------------- | ----------------- | -------------- | ---------------- | ------------- |
| `/`            | 594               | 174            | 388              | 177           |
| `/curriculum`  | 701               | 185            | 723              | 197           |
| `/datenschutz` | 465               | 131            | 249              | 87            |

The page works for less than a third of the time it is charged for. By CPU time it would block for
about 200 ms or less, which is what Lighthouse scores with 90 and more. That is an estimate, not a
score. The rest is loading and starting the framework and hydrating the page.

### Every run

Load is the 1-minute load average before and after the run.

| Series | Page           | Run | Perf. | A11y | Best pr. | SEO | FCP  | LCP  | TBT  | CLS   | Speed index | Load        | CPU index |
| ------ | -------------- | --- | ----- | ---- | -------- | --- | ---- | ---- | ---- | ----- | ----------- | ----------- | --------- |
| Before | `/`            | 1   | 75    | 100  | 100      | 100 | 1787 | 1787 | 1141 | 0.000 | 2193        | 0.99 → 1.17 | 1341.5    |
| Before | `/`            | 2   | 82    | 100  | 100      | 100 | 1820 | 1820 | 649  | 0.000 | 1985        | 0.95 → 1.47 | 1360      |
| Before | `/`            | 3   | 81    | 100  | 100      | 100 | 1581 | 1581 | 722  | 0.000 | 1833        | 0.94 → 0.95 | 1380      |
| Before | `/curriculum`  | 1   | 73    | 100  | 100      | 100 | 1645 | 2458 | 1249 | 0.000 | 1847        | 0.99 → 0.91 | 1365.5    |
| Before | `/curriculum`  | 2   | 74    | 100  | 100      | 100 | 1776 | 2494 | 1068 | 0.000 | 1901        | 0.95 → 0.95 | 1368      |
| Before | `/curriculum`  | 3   | 75    | 100  | 100      | 100 | 1404 | 1404 | 1249 | 0.000 | 1800        | 0.95 → 1.03 | 1373.5    |
| Before | `/datenschutz` | 1   | 78    | 100  | 100      | 100 | 1119 | 1119 | 989  | 0.000 | 1875        | 0.91 → 0.95 | 1366      |
| Before | `/datenschutz` | 2   | 84    | 100  | 100      | 100 | 1431 | 1431 | 619  | 0.000 | 1718        | 0.95 → 1.21 | 1367      |
| Before | `/datenschutz` | 3   | 81    | 100  | 100      | 100 | 1638 | 1638 | 741  | 0.000 | 1850        | 1.03 → 0.94 | 1355.5    |
| After  | `/`            | 1   | 80    | 100  | 100      | 100 | 1308 | 1308 | 874  | 0.000 | 1618        | 0.99 → 1.70 | 1380      |
| After  | `/`            | 2   | 81    | 100  | 100      | 100 | 1137 | 1137 | 789  | 0.000 | 1502        | 0.89 → 1.08 | 1367      |
| After  | `/`            | 3   | 81    | 100  | 100      | 100 | 1262 | 1262 | 769  | 0.000 | 1484        | 0.93 → 0.94 | 1371.5    |
| After  | `/curriculum`  | 1   | 73    | 100  | 100      | 100 | 1219 | 1219 | 1794 | 0.000 | 1523        | 0.95 → 1.04 | 1363      |
| After  | `/curriculum`  | 2   | 77    | 100  | 100      | 100 | 1161 | 1161 | 1160 | 0.000 | 1449        | 0.99 → 1.13 | 1370      |
| After  | `/curriculum`  | 3   | 78    | 100  | 100      | 100 | 1107 | 1107 | 984  | 0.000 | 1428        | 0.94 → 1.24 | 1363.5    |
| After  | `/datenschutz` | 1   | 85    | 100  | 100      | 100 | 1150 | 1150 | 599  | 0.001 | 1301        | 0.95 → 0.89 | 1323      |
| After  | `/datenschutz` | 2   | 85    | 100  | 100      | 100 | 1194 | 1194 | 596  | 0.000 | 1399        | 0.96 → 1.42 | 1367      |
| After  | `/datenschutz` | 3   | 86    | 100  | 100      | 100 | 1207 | 1207 | 542  | 0.000 | 1378        | 0.96 → 1.60 | 1376.5    |

### Browser checks on the "After" build

- axe (`apps/web/tools/a11y.ts`, WCAG 2.1 A/AA and best practices): no violations on the three
  pages, `/impressum`, `/login`, `/cv-print` and the 404 page, in light and dark, at 1280×800 and
  375×812.
- Theme: with all script files held back, every frame up to the first paint and after it had the
  right theme and background, and hydration kept them. Checked on the three pages with a cookie
  opposite to the system scheme, with `system`, and without a cookie in both schemes.
- `pnpm test:journey` passed.

## Measuring the deployed site

Do this on a computer with at least four cores and nothing else running, once the build is deployed.

1. Open each page once, so the edge cache has it.
2. Run this three times for each of `/`, `/curriculum` and `/datenschutz`, one run after another:

   ```sh
   npx lighthouse@13.9.1 https://christophstach.dev/ --output=json --output-path=home-1.json \
     --chrome-flags="--headless"
   ```

3. Take the median per category. A run counts when its `environment.benchmarkIndex` is above 1000
   and its `runWarnings` are empty.

Staging works the same with `https://staging.christophstach.dev`, except for SEO: it is `noindex` on
purpose, so `is-crawlable` fails there. PageSpeed Insights (<https://pagespeed.web.dev>) measures
either address without a computer of your own.

## First series, 2026-12-26

Measured on 2026-12-26 for the OpenSpec change `complete-seo-structured-data`.

**The performance numbers are provisional.** The machine has one core and was shared with other
builds and tests: its load average was 7.6–12.9, and Lighthouse's own CPU benchmark index varied
from 96 to 372 between runs. They can't show whether the target is met, or compare the two series.
Accessibility, best practices and SEO gave the same score in all three runs of each page and series.

### Setup

- **Build**: `vite build` of a copy of the working tree, whose cache and middleware code predates
  `fix-cached-csp-nonces`. The second series adds the fixes listed below.
- **Server**: a Node server in place of the Worker, on HTTPS and HTTP/2 with brotli, running the
  built handler and serving `dist/client` with its `_headers`. D1 is the in-memory database of
  `apps/web/tests/fixtures/local-d1.ts` with the committed migrations and their seed content.
- **Indexing**: `APP_STAGE=production`, and Chrome resolves `christophstach.dev` to that server, so
  the pages answer as in production (no `X-Robots-Tag`, matching canonical URLs). No request went to
  the live site. The same build with `APP_STAGE=staging` on `staging.christophstach.dev` answered
  with `X-Robots-Tag: noindex, nofollow` and `Disallow: /`.
- **Cache**: a fresh Chrome per run, so the browser cache was cold. The edge cache was an in-memory
  stand-in, warm for `/` and `/curriculum`; `/datenschutz` isn't edge cached.
- **Lighthouse** 13.9.1, default mobile settings (412×823, simulated throttling: 150 ms RTT,
  1,638 kbit/s, 4× CPU), Chrome for Testing 161.0.8219.4 (headless shell), one run at a time.

### Medians

| Series | Page           | Performance (provisional) | Accessibility | Best practices | SEO |
| ------ | -------------- | ------------------------- | ------------- | -------------- | --- |
| Before | `/`            | 60                        | 100           | 92             | 100 |
| Before | `/curriculum`  | 36                        | 100           | 92             | 100 |
| Before | `/datenschutz` | 62                        | 100           | 92             | 92  |
| After  | `/`            | 55                        | 100           | 100            | 100 |
| After  | `/curriculum`  | 34                        | 100           | 100            | 100 |
| After  | `/datenschutz` | 55                        | 100           | 100            | 100 |

### Findings

- **SEO, `/datenschutz`**: the link to the data protection authority had its URL as its text. It
  now says where it leads.
- **Best practices, every page**: the CSP blocked TanStack Router's inline scroll restoration
  script, which had no nonce. The second series passes the request's script nonce to the router
  (`ssr: { nonce }` in `createRouter`), **in the measured copy only**: until the app does the same,
  best practices stays at 92.
- **Performance**: not judged, see above. Independent of the load: 268–369 KiB per page, of it about
  125 KiB of scripts in 41–43 files, and no layout shift beyond 0.001. Lighthouse estimates 65 KiB
  saved on `/images/hero.webp`, a lossless file of 77 KiB. Measure again on an idle machine or
  against staging before changing it.

### Every run

FCP, LCP and TBT in ms. Load is the 1-minute load average when the run started.

| Series | Page           | Run | Perf. | A11y | Best pr. | SEO | FCP   | LCP   | TBT   | CLS   | Load | CPU index |
| ------ | -------------- | --- | ----- | ---- | -------- | --- | ----- | ----- | ----- | ----- | ---- | --------- |
| Before | `/`            | 1   | 65    | 100  | 92       | 100 | 2131  | 2131  | 5133  | 0.000 | 10.0 | 363.5     |
| Before | `/curriculum`  | 1   | 38    | 100  | 92       | 100 | 2737  | 7174  | 5587  | 0.000 | 9.1  | 141       |
| Before | `/datenschutz` | 1   | 62    | 100  | 92       | 92  | 1602  | 1602  | 7190  | 0.000 | 8.6  | 153.5     |
| Before | `/`            | 2   | 60    | 100  | 92       | 100 | 2404  | 2404  | 6425  | 0.000 | 8.8  | 356       |
| Before | `/curriculum`  | 2   | 33    | 100  | 92       | 100 | 2395  | 11459 | 11714 | 0.000 | 8.0  | 115.5     |
| Before | `/datenschutz` | 2   | 50    | 100  | 92       | 92  | 2319  | 4581  | 3348  | 0.000 | 8.5  | 144.5     |
| Before | `/`            | 3   | 60    | 100  | 92       | 100 | 2458  | 2458  | 6003  | 0.000 | 7.8  | 119       |
| Before | `/curriculum`  | 3   | 36    | 100  | 92       | 100 | 2290  | 12047 | 13726 | 0.000 | 7.6  | 182.5     |
| Before | `/datenschutz` | 3   | 66    | 100  | 92       | 92  | 2271  | 2271  | 2893  | 0.000 | 7.9  | 372       |
| After  | `/`            | 1   | 55    | 100  | 100      | 100 | 2741  | 2741  | 8851  | 0.000 | 8.5  | 118       |
| After  | `/curriculum`  | 1   | 34    | 100  | 100      | 100 | 3171  | 8254  | 7377  | 0.000 | 8.5  | 175.5     |
| After  | `/datenschutz` | 1   | 60    | 100  | 100      | 100 | 2525  | 2525  | 4909  | 0.000 | 7.6  | 138.5     |
| After  | `/`            | 2   | 48    | 100  | 100      | 100 | 2515  | 4211  | 6781  | 0.000 | 9.1  | 136.5     |
| After  | `/curriculum`  | 2   | 37    | 100  | 100      | 100 | 2737  | 9074  | 8471  | 0.000 | 9.2  | 152.5     |
| After  | `/datenschutz` | 2   | 55    | 100  | 100      | 100 | 2821  | 2821  | 3600  | 0.000 | 10.4 | 117.5     |
| After  | `/`            | 3   | 64    | 100  | 100      | 100 | 910   | 910   | 11409 | 0.000 | 11.6 | 182.5     |
| After  | `/curriculum`  | 3   | 28    | 100  | 100      | 100 | 4213  | 9685  | 15187 | 0.000 | 11.6 | 96.5      |
| After  | `/datenschutz` | 3   | 25    | 100  | 100      | 100 | 12476 | 34157 | 46279 | 0.001 | 12.9 | 149       |

### Browser checks on the second build

- axe (WCAG 2.1 A/AA and best practices): no violations on the three pages, in light and dark, at
  1280×800 and 375×812.
- Theme: with a `color-mode` cookie opposite to the system scheme, the cookie's theme and
  background were in place at the first animation frame with a body, before hydration.
- Navigation from `/` to `/datenschutz` to `/impressum` and back: one graph and one canonical URL
  on indexable pages, none on `/impressum`, and no console errors.
