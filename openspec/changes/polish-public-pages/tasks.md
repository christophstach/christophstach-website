# Tasks

## 1. Shared styles

- [x] 1.1 Add `.chip--neutral` to `packages/ui/src/styles/components.css`, use it in `HomeStack`, `CvTimeline` and `CurriculumProjects`, and remove `.chip--accent` and the duplicated rules of `.tree__item`. Update the chip entries in `DESIGN.md`, front matter included. Verify that `grep -rn "chip--accent" apps packages DESIGN.md` finds nothing outside build output and `pnpm lint:design` passes.
- [x] 1.2 Give `.button--primary` a transparent 1px border. Verify in the browser that primary and outline buttons have the same height on `/` and in an admin save bar.

## 2. Home page

- [x] 2.1 Replace the hero text and the two about passages with the wording in design.md. Extend the component tests: the introduction names the employer and the platform.
- [x] 2.2 Move the portrait into the terminal window, remove its caption, and set the dots to `0.75rem`. Update the hero entry in `DESIGN.md`. Verify at 320, 896, 1024 and 1440px that the name stays on one line from 896px and nothing overflows.
- [x] 2.3 Replace `HomeStats` with `HomeResults` as in design.md, and remove `companyCount`, `degreeCount` and `totalSkills` from the home route and its test data. Update the stat entries in `DESIGN.md`. Verify in a component test that the three results have their figure and explanation in one list item, that axe reports no violations, and that `grep -rnE "HomeStats|companyCount|totalSkills" apps/web/src apps/web/tests` finds nothing.
- [x] 2.4 Compare the three results with the live curriculum and confirm the figures and the "~" agree.
- [x] 2.5 Rename the CV download to "Download CV (PDF)" in the hero and the contact card, without the `$`. Verify in a component test that both links have that name and the PDF's address.
- [x] 2.6 Rebuild the contact card with the email buttons first and the other four as text links. Update `DESIGN.md`. Verify in component tests that the email actions come first in the DOM, the address is absent until "Reveal email" is clicked and is then a `mailto:` link, and axe reports no violations.
- [x] 2.7 Set the minimum sizes of the hero's and the contact card's actions. Verify in the browser with touch emulation that each is at least 44 by 44px.

## 3. Curriculum and footer

- [x] 3.1 Remove the current marker's glow, mute the `+` markers and set the marker's offset to `0.125rem`. Update the timeline and glow entries in `DESIGN.md`. Verify in both themes that the current job is still recognizable.
- [x] 3.2 Keep hyphenated words of a timeline title together. Verify in a component test that the title's text is unchanged and "(part-time," is one unit, and in the browser that it doesn't break at 320, 1024 and 1440px.
- [x] 3.3 Give the footer's copyright the size of its links and verify the computed sizes are equal.

## 4. Integrated verification

- [x] 4.1 Look at `/` and `/curriculum` in light and dark at 320, 768 and 1440px, compare them with the live site, and confirm there is no horizontal scrolling and the text contrast clears 4.5:1.
- [x] 4.2 Confirm the initial HTML of `/` contains the introduction and not the email address.
- [ ] 4.3 Run `pnpm check`, `pnpm test:journey` and `openspec validate --all --strict`, and confirm all pass.
