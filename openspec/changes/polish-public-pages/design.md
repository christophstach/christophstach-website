# Design

## Context

See proposal.md for the motivation. What shapes the approach:

- `hero.webp` is 272×288 pixels, and no larger version is in the git history. The terminal window is about 476px high on a desktop, so the portrait can't be scaled up to match it.
- `.button` is shared with the admin. The outline variant is 44px high, the primary one 42px because it has no border, and icon-only ones 38px because they have no line of text. The contact card's email buttons reduce their padding to 36px.
- `.chip--accent` is used only by `CvTimeline` and `CurriculumProjects`. The home page's `HomeStack` has its own neutral chip in `home.module.css`.
- `h1`–`h6` have `text-wrap: balance`, which may break a line after any hyphen.
- `DESIGN.md` allows one primary button per view, and says to drop the `$` where an icon names the action.

## Goals / Non-Goals

**Goals:**

- Fix each flaw where it starts: shared classes when both pages have it, the module otherwise.
- Leave the admin's layout as it is, apart from the primary button's 2px.

**Non-Goals:**

- New tokens, dependencies or scripts in the browser.

## Decisions

### The portrait becomes a pane inside the terminal

From `56rem`, `.terminal__body` is a grid of the text and a `16rem` portrait at the top right. The container's 1040px leaves 40rem for the text beside it. Below `56rem` the portrait follows the text and the actions, as today. It keeps its size, its `alt` text, `fetchpriority="high"` and the grayscale filter.

Alternatives: scaling it to the window's height would blur a 272px source; centering it beside the window keeps two loose boxes. A new photo of at least 960px would allow a larger portrait later, without changing this layout.

### Hero and about text

Hero:

> At **MBition (Mercedes-Benz)** I own the **Python** platform on which multiple teams build and run their **LLM agents**. Its service is the cloud backend for the in-car voice assistant in several million vehicles. My background is in **web development** with Vue, Nuxt, React and TypeScript.

First about paragraph, without what moved up:

> At **MBition**, I re-architected the agent platform from synchronous to fully asynchronous **Python**, which removed the need for multiple worker processes. I also rebuilt its CI/CD pipelines and gave every merge request its own **Kubernetes** pod, so contributors can validate their changes.

Last sentence of the second about paragraph, whose figure is now a result:

> I owned code quality across the team and consolidated multiple products into a pnpm monorepo.

Every fact comes from the current page or the curriculum. The role line keeps "10+ yrs", now the only place that gives the years.

### Results replace the counts

| Figure | Explanation                                                     |
| ------ | --------------------------------------------------------------- |
| 50%    | less memory per Kubernetes pod, down from 4 GB to 2 GB          |
| 15 min | per deployment, down from ~2 hours by hand                      |
| ~50%   | shorter build times, with several products in one pnpm monorepo |

`HomeStats` becomes `HomeResults`, a list without props under the label `results`. It keeps the tiles' look: one column on phones, three from `48rem`, with the explanation in the reading font, as it is a phrase and no longer a label. The figures don't count up.

The texts live in the component, as those of `HomeAbout` do. Alternatives: reading them from CV bullets would mean parsing prose, and a table of their own is too much for three lines.

The route stops computing `companyCount`, `degreeCount` and `totalSkills`; `yearsEmployed` stays for the hero. The API's home answer keeps `degreeCount`: site and API are two Workers, and a site from before the deployment would fail to decode an answer without it. It can go in a later change, once no site reads it.

### Equal button heights

`.button--primary` gets a `1px solid transparent` border in `components.css`, so it matches the outline variant everywhere. In `home.module.css` the actions of the hero and the contact card get `min-block-size: 2.75rem`, icon-only ones the same `min-inline-size`, and `.contact__copy` loses its reduced padding.

Alternative: a minimum size on `.button` itself. It would enlarge the compact admin buttons.

### Contact card

"Reveal email" and "Copy email" stay outline buttons on the first row. The other four become `.text-link` with their icons on the second row, with a 44px minimum height. Email leads without a second primary button on the page.

### One neutral chip

`.chip--neutral` in `components.css` takes over the look of `.tree__item` (`--color-border-strong`, `--color-text-soft`). `HomeStack`, `CvTimeline` and `CurriculumProjects` use it, and `.chip--accent` goes, as nothing else uses it.

### Titles that don't break at hyphens

`CvTimeline` renders the words of a title that contain a hyphen in an `inline-block` span. Such a word moves to the next line whole, and still wraps inside when it is wider than the line. `CvText` stays unchanged, because the printed CV uses it.

Alternatives: non-breaking hyphens (U+2011) would end up in copied text and searches; `white-space: nowrap` could overflow a narrow phone.

### Smaller fixes

- Timeline: `--glow-accent` leaves the current marker, whose solid green already marks it; the `+` markers use `--color-text-muted`.
- Footer: the copyright's `<small>` gets `font-size: inherit`.
- Off-grid sizes: chip padding `0.1rem` becomes `0.125rem`, terminal dots `0.7rem` become `0.75rem`, the timeline marker's offset `0.1rem` becomes `0.125rem`.

## Risks / Trade-offs

- [The results are fixed texts and may drift from the CV in the database] → The spec ties them to the curriculum; compare them when a CV bullet with a figure changes.
- [Beside the portrait, the 60px name has little room at 896px] → Check the widths 896px and 1024px; if the name wraps, raise the split's breakpoint.
- ["Download CV (PDF)" is longer than "cv.pdf"] → The row wraps already; check it at 320px.
- [Neutral chips make the curriculum quieter] → Employers, links and the current job stay green, so they stand out more.
- [jsdom measures no sizes] → Heights, overflow and contrast are checked in a browser, in both themes; order, names and the hidden address are component tests.

## Migration Plan

Ships as a normal deployment. Cached pages are keyed by build, so nothing has to be purged. Reverting the commits rolls it back.
