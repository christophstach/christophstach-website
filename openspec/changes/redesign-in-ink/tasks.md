# Tasks

## 1. Shared styles

- [x] 1.1 Replace fonts, tokens, base, components, forms and admin styles. Verify that the build has no reference to a removed class or token.
- [x] 1.2 Keep the paper's look with its own fonts and accent. Verify that every element of `/cv-print` has the same box, font and color as before, and the PDF the same page count.

## 2. Public pages

- [x] 2.1 Add `careerChart()` with unit tests: overlap, ongoing entry, year ticks.
- [x] 2.2 Rebuild the home page around the chart, and renew it when the website CV changes. Verify with component tests and the publish tests.
- [x] 2.3 Rebuild the curriculum, legal, login and error pages, header and footer. Verify at 320, 768, 1440 and 1920px in both modes that nothing scrolls sideways.

## 3. Admin

- [ ] 3.1 Rebuild the shell, panels, tables and forms. Verify each screen in both modes and on a phone.
- [x] 3.2 Recompose the overview in two columns, and put labels in sentence case.

## 4. Documents and verification

- [x] 4.1 Rewrite `DESIGN.md`, update `AGENTS.md`, and render the social card anew.
- [x] 4.2 Run Hallmark's sweep, `pnpm check`, `pnpm a11y`, `pnpm test:journey` and `openspec validate --all --strict`.
