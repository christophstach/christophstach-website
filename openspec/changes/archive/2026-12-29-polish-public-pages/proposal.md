# Proposal

## Why

The home page and the curriculum are consistent but carry small flaws a recruiter meets first: a hero text that could describe any senior engineer, buttons of three heights in one row, a contact card where nothing leads, and green on so many elements that it no longer marks anything. The site should say what Christoph works on at once and make the CV and the email easy to reach.

## What Changes

**Home page**

- The hero text says what the work is now, from facts already on the page, instead of a general profile. The "about" section drops what this and the results move up.
- The portrait moves into the terminal window, so no empty corner remains beside it. Its caption "portrait.webp, 1 image rendered" goes.
- Three results replace the four career counts (years, companies, degrees, technologies): half the memory use, deployment in 15 minutes instead of ~2 hours, and about half the build time. Each says in plain words what it measures. The years stay in the hero, the degrees in "about", the technologies in the stack.
- In the contact card, email comes first as buttons; curriculum, CV, LinkedIn and GitHub follow as quieter links.
- Buttons in one row share one height, at least 44px in the hero and the contact card.

**Curriculum**

- Technology chips become neutral like the home page's, bullet markers become muted, and the current job's marker loses its glow. Green stays on links, employers, section labels and the current job.
- A job title no longer breaks inside a hyphenated word ("part-/time").

**Both**

- The CV download has one name everywhere, "Download CV (PDF)", without a `$` prompt in front of its icon.
- The footer's copyright has the size of the links beside it.
- Sizes off the 4px grid in the touched styles move onto it (2px steps inside small controls).
- `DESIGN.md` describes the result.

**Not in this change**

- Editing the results in the admin. They are text in the site, like the hero and "about".
- Removing `degreeCount` from the API's home answer, which the site no longer reads (see design.md).
- The palette, fonts, section order, graph-paper grid and terminal motif; the admin's design; the printed CV; CV content in the database; the social card and meta descriptions.

## Capabilities

### New Capabilities

- `public-profile`: what the public home page and curriculum let a visitor learn and do: current work, results, the CV download and contact.

### Modified Capabilities

None.

## Impact

- `apps/web`: the components in `src/components/home/`, `CvTimeline`, `CurriculumProjects`, `AppFooter`, the curriculum route, their CSS Modules, and the component tests.
- `packages/ui`: `components.css` (a neutral chip replaces the accent one; the primary button gets a transparent border). The button change also reaches the admin, where primary buttons grow by 2px to match the outline ones.
- `DESIGN.md`.
- No change to the API, the contract, the database, dependencies or caching.
