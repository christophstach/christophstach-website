---
version: alpha
name: "christophstach.dev — Ink"
description: "Black type on white paper, hairlines instead of boxes, and one teal that marks what is current. One family, Epilogue, for the public site and the admin; the printed CV keeps a look of its own."
colors:
  primary: "#0d0d0d"
  on-primary: "#fefdfb"
  primary-dim: "#292929"
  current: "#00746d"
  current-container: "#c3f3ef"
  on-current-container: "#022d2b"
  secondary: "#a14a08"
  error: "#b4232a"
  background: "#fefdfb"
  surface: "#f6f5f2"
  raised: "#ffffff"
  on-surface: "#292929"
  on-surface-bright: "#0d0d0d"
  on-surface-variant: "#525252"
  outline: "#80807e"
  outline-dim: "#bebebb"
  outline-variant: "#dbdbd8"
  dark:
    primary: "#f2f2f0"
    on-primary: "#100f0e"
    current: "#6ed2c9"
    current-container: "#063836"
    on-current-container: "#c3f3ef"
    secondary: "#ffb454"
    error: "#ff7b7b"
    background: "#100f0e"
    surface: "#171716"
    raised: "#1f1f1e"
    on-surface: "#d8d7d5"
    on-surface-bright: "#f2f2f0"
    on-surface-variant: "#a5a5a2"
  paper:
    surface: "#ffffff"
    on-surface: "#1b2321"
typography:
  headline-display:
    fontFamily: "Epilogue, ui-sans-serif, system-ui, sans-serif"
    fontSize: 8rem
    fontWeight: 700
    lineHeight: 1
    letterSpacing: -0.04em
  headline-lg:
    fontFamily: "Epilogue, ui-sans-serif, system-ui, sans-serif"
    fontSize: 5.25rem
    fontWeight: 700
    lineHeight: 1
    letterSpacing: -0.04em
  headline-md:
    fontFamily: "Epilogue, ui-sans-serif, system-ui, sans-serif"
    fontSize: 3.25rem
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: -0.04em
  headline-sm:
    fontFamily: "Epilogue, ui-sans-serif, system-ui, sans-serif"
    fontSize: 2rem
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: -0.04em
  title-md:
    fontFamily: "Epilogue, ui-sans-serif, system-ui, sans-serif"
    fontSize: 1.3125rem
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: -0.02em
  title-sm:
    fontFamily: "Epilogue, ui-sans-serif, system-ui, sans-serif"
    fontSize: 1rem
    fontWeight: 600
    lineHeight: 1.3
  body-lg:
    fontFamily: "Epilogue, ui-sans-serif, system-ui, sans-serif"
    fontSize: 1.1875rem
    fontWeight: 400
    lineHeight: 1.65
  body-md:
    fontFamily: "Epilogue, ui-sans-serif, system-ui, sans-serif"
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.55
  body-sm:
    fontFamily: "Epilogue, ui-sans-serif, system-ui, sans-serif"
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.55
  label-md:
    fontFamily: "Epilogue, ui-sans-serif, system-ui, sans-serif"
    fontSize: 0.875rem
    fontWeight: 600
    lineHeight: 1.55
  label-sm:
    fontFamily: "Epilogue, ui-sans-serif, system-ui, sans-serif"
    fontSize: 0.8125rem
    fontWeight: 600
    lineHeight: 1.55
  code:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.55
  paper-body:
    fontFamily: "IBM Plex Sans, system-ui, sans-serif"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
  paper-label:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: 11.5px
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: 0.06em
spacing:
  space-1: 0.25rem
  space-1-5: 0.375rem
  space-2: 0.5rem
  space-2-5: 0.625rem
  space-3: 0.75rem
  space-4: 1rem
  space-5: 1.25rem
  space-6: 1.5rem
  space-8: 2rem
  space-10: 2.5rem
  space-12: 3rem
  space-14: 3.5rem
  space-16: 4rem
  space-24: 6rem
  container-max: 90rem
  content-max: 42rem
  header-height: 4rem
rounded:
  sm: 0.25rem
  md: 0.625rem
  lg: 0.75rem
  full: 9999px
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: cubic-bezier(0.16, 1, 0.3, 1)
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2}"
  button-outline:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface-bright}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2}"
  state:
    backgroundColor: "{colors.current-container}"
    textColor: "{colors.on-current-container}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
    padding: "{spacing.space-2-5}"
  nav-current:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.current}"
    typography: "{typography.label-md}"
  input:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2}"
  panel:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-md}"
  panel-title:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface-bright}"
    typography: "{typography.title-md}"
  panel-meta:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface-variant}"
    typography: "{typography.body-sm}"
  well:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.lg}"
    padding: "{spacing.space-5}"
  status-warn:
    backgroundColor: "{colors.background}"
    textColor: "{colors.secondary}"
    typography: "{typography.label-md}"
  menu-item:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2}"
  menu-item-danger:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.error}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2}"
  button-primary-dark:
    backgroundColor: "{colors.dark.primary}"
    textColor: "{colors.dark.on-primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2}"
  button-outline-dark:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.on-surface-bright}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2}"
  state-dark:
    backgroundColor: "{colors.dark.current-container}"
    textColor: "{colors.dark.on-current-container}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
    padding: "{spacing.space-2-5}"
  nav-current-dark:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.current}"
    typography: "{typography.label-md}"
  input-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2}"
  panel-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.on-surface}"
    typography: "{typography.body-md}"
  panel-title-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.on-surface-bright}"
    typography: "{typography.title-md}"
  panel-meta-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.on-surface-variant}"
    typography: "{typography.body-sm}"
  well-dark:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.lg}"
    padding: "{spacing.space-5}"
  status-warn-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.secondary}"
    typography: "{typography.label-md}"
  menu-item-dark:
    backgroundColor: "{colors.dark.raised}"
    textColor: "{colors.dark.on-surface}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2}"
  menu-item-danger-dark:
    backgroundColor: "{colors.dark.raised}"
    textColor: "{colors.dark.error}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2}"
  button-primary-hover:
    backgroundColor: "{colors.primary-dim}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-md}"
  cv-paper:
    backgroundColor: "{colors.paper.surface}"
    textColor: "{colors.paper.on-surface}"
    typography: "{typography.paper-body}"
---

# Design System: christophstach.dev

## Overview

**North star: a printed page about a career.** Black ink on white paper, one typeface set very large and quite small, hairlines where other sites draw boxes, and a single teal that means "now".

The public pages are read by recruiters and engineers who scan for facts, so the facts lead: the home page opens on a chart of every job and degree on one time axis, then the name. The admin (`/admin`) is a daily tool for one person and uses the same ink and type at working size.

| Surface                     | Character                                            | Theme          |
| --------------------------- | ---------------------------------------------------- | -------------- |
| Public (`/`, `/curriculum`) | Expressive: display type, the career chart, wide air | Light and dark |
| Admin (`/admin`)            | Calm: open panels, ruled lists, native forms         | Light and dark |
| Paper (CV, cover letter)    | A4 with its own fonts and one green accent           | Always light   |

The styles ship as layered (`@layer`) CSS from `packages/ui/src/styles/`: `index.css` (public and shared), `admin.css` (loaded by `AdminShell`) and `print.css` (the paper). Each entry declares the same layer order first, because the stylesheet a page loads first sets it.

## Colors

Components use only the semantic tokens of `packages/ui/src/styles/tokens.css`. `.dark` swaps them, and so does `.on-ink`, a dark band on a light page.

| Role               | CSS token                               | Light     | Dark      | Usage                                      |
| ------------------ | --------------------------------------- | --------- | --------- | ------------------------------------------ |
| Page               | `--color-bg`                            | `#fefdfb` | `#100f0e` | The paper                                  |
| Quiet area         | `--color-surface`                       | `#f6f5f2` | `#171716` | Sidebar, wells (create forms, editor rail) |
| Raised             | `--color-raised`                        | `#ffffff` | `#1f1f1e` | Menus, popovers, the save bar              |
| Heading            | `--color-heading`                       | `#0d0d0d` | `#f2f2f0` | Headings, row titles                       |
| Text               | `--color-text`, `--color-text-soft`     | `#292929` | `#d8d7d5` | Reading text, form values                  |
| Muted text         | `--color-text-muted`                    | `#525252` | `#a5a5a2` | Dates, hints, table heads                  |
| Row rule           | `--color-border`                        | `#dbdbd8` | `#2e2e2c` | Between rows                               |
| Group rule         | `--color-border-strong`                 | `#bebebb` | `#484846` | Between groups, around floating layers     |
| Ink rule           | `--color-rule`                          | `#0d0d0d` | `#d8d7d5` | The line a list or panel opens on          |
| Control outline    | `--color-border-control`                | `#80807e` | `#757472` | Inputs, checkboxes, filters (3:1)          |
| Action             | `--color-action`, `-hover`, `-contrast` | `#0d0d0d` | `#f2f2f0` | Filled button, ticked checkbox             |
| Link               | `--color-link`, `--color-link-line`     | `#0d0d0d` | `#f2f2f0` | Ink text, a grey underline                 |
| Current            | `--color-accent`                        | `#00746d` | `#6ed2c9` | The present job, the open page, the focus  |
| Current, as a fill | `--color-accent-subtle-bg`, `-text`     | `#c3f3ef` | `#063836` | "Now", the open sidebar item, a good fit   |
| Attention          | `--color-signal`                        | `#a14a08` | `#ffb454` | Admin only: due, failed, worth a check     |
| Deletion           | `--color-danger`                        | `#b4232a` | `#ff7b7b` | Admin only: delete, invalid input          |
| Chart bars         | `--color-bar-work`, `--color-bar-study` | `#0d0d0d` | `#d8d7d5` | A finished job; a degree is a lighter grey |

Data series (postings per collector) take `--color-data-1` to `-3` in that order and `--color-data-other` for the rest. None is teal, amber or red, so a series never reads as a state; each has 3:1 on the page and stays apart with a color vision deficiency.

The paper pins its palette in `print.css` (`--cv-text` `#1b2321`, `--cv-accent` `#087a5e`) and stays white in dark mode.

- **Teal means current.** Actions and links are ink. A color that carries no meaning isn't used.
- **Contrast.** Text clears 4.5:1 on page, quiet area and raised layer in both modes; control outlines clear 3:1.

## Typography

**Epilogue** (400, 600, 700) sets everything on the site and in the admin. **JetBrains Mono** (400) is for real code only: ids and secrets. The paper uses IBM Plex Sans and JetBrains Mono. All are self-hosted from Fontsource with static weights, because Chromium prints variable fonts as outlines and the serverless one has no system fonts.

Epilogue draws its tilde too small to read, so "~2 hours" would look like "-2 hours". `fonts.css` maps that one character to the same file, enlarged.

| Step          | Token            | Size            | Use                              |
| ------------- | ---------------- | --------------- | -------------------------------- |
| Display       | `--text-display` | up to `8rem`    | The name on `/`                  |
| Page title    | `--text-title`   | up to `5.25rem` | Curriculum, legal, login, errors |
| Figure        | `--text-figure`  | up to `5.25rem` | Results on `/`                   |
| Section title | `--text-section` | up to `3.25rem` | Public sections, admin figures   |
| Admin title   | `--text-3xl`     | `2rem`          | The title of an admin page       |
| Panel, entry  | `--text-xl`      | `1.3125rem`     | Panels, timeline entries         |
| Lead          | `--text-lg`      | `1.1875rem`     | Introductions                    |
| Body          | `--text-base`    | `1rem`          | Reading text, inputs, row titles |
| Small         | `--text-sm`      | `0.875rem`      | Labels, buttons, metadata, hints |
| Smallest      | `--text-xs`      | `0.8125rem`     | Table cells, tags                |

Large type is set tight (`--tracking-display`, `-0.04em`), text at its natural spacing. Labels are sentence case in the body face: no capitals, no tracking, no line above a heading that announces it. Numbers that compare use `tabular-nums`. Prose stops at `--content-max` (`42rem`).

## Layout

Public pages sit in `.container` (`90rem`, centered). Sections are separated by space (`--space-section`), lists by rules. Two-column sections put the title left and the content right, and stack below `56rem`.

Admin pages sit beside a `15rem` sidebar that collapses to an icon rail, or below a top bar under `48rem`. `.admin-page` is at most `84rem` wide. The overview has two columns from `80rem`: what asks for something, then what is good to know. Lists follow the width of their column (container queries), not the screen's.

Single-column grids use `minmax(0, 1fr)`, and long words wrap, so nothing scrolls sideways at 320px.

## Elevation & Depth

The page is flat. Only what floats over it (menus, popovers, the save bar) is raised: `--color-raised`, a border, and `--shadow-lg` in light mode. The A4 previews carry `--color-paper-shadow`. Never a box inside a box.

## Shapes

- `--radius-sm` (4px): checkboxes, tags, chart bars.
- `--radius-md` (10px): buttons, inputs, navigation items.
- `--radius-lg` (12px): wells, photographs, floating layers.
- `--radius-full`: states only (`.state`, `.role-tag`).

## Motion

State changes take 120ms, and a pressed button moves 1px. Nothing enters, loops or follows the scroll. Under `prefers-reduced-motion` transitions are off.

## Voice

Plain, specific sentences. Buttons name what happens ("Download CV (PDF)", "Mark as sent"). An empty list says what is missing, an error what failed and what to do. Facts in a row are separated by commas or by space, not by dots. Titles in the admin are sentence case. The paper carries no decoration that a text extraction would pick up.

## Components

- **Buttons (`.button`):** `--primary` is ink, at most one per view; `--outline` is a quiet fill with a border. `--large` (48px) is for the public pages, `--icon` tightens the sides.
- **Link (`.text-link`):** ink, semibold, a grey underline that turns to ink on hover.
- **State (`.state`, `.role-tag`):** a teal pill with a word: "Now", or the public role of a CV.
- **Terms (`.terms`):** technologies as a comma-separated list. They aren't tags, since nothing happens when you press them.
- **Career chart (`CareerChart`):** an ordered list with title and employer as text; the bar is drawn from two percentages and hidden from screen readers, which hear the dates. Jobs are ink, degrees grey, what goes on now is teal.
- **Timeline (`CvTimeline`):** dates and the "Now" state beside each entry, a rule between entries. Hyphenated words in a title stay on one line.
- **Results (`HomeResults`):** three figures, each with the phrase that says what it measures. They come from the curriculum and keep its `~`.
- **Panel (`.panel`):** an ink rule, a title, the content flush with the page. `.panel__rows` are divided by hairlines, and a hovered row underlines its title.
- **Table (`AdminTable`):** the first and last column stand on the panel's edges; a hovered row takes a light tint. Narrow tables stack, each value under its column's name.
- **Well (`.create`, the editor's rail):** a quiet area with `--radius-lg` and no border, for a form or a preview beside the content.
- **Status (`.admin-status`):** words. Only one that asks for something is amber and semibold.
- **Fields (`.field`, `.input`):** native controls, a semibold label above, a hint below. The focus is a 2px teal outline.
- **Icons:** Tabler paths inlined in `packages/ui/src/components/icons.tsx`, with `aria-hidden`.

## Do's and Don'ts

### Do

- **Do** use semantic tokens only, and reuse the shared classes before writing new ones.
- **Do** check a change in light, dark and at 320px, with the keyboard focus visible.
- **Do** say a state in words, with color as the second sign.
- **Do** compare `/cv-print` before and after a change to shared styles: the paper must not move.

### Don't

- **Don't** use teal for a button, a link or decoration.
- **Don't** frame a list or a section in a card, or put one well into another.
- **Don't** set labels in capitals or in the mono face, and don't join facts with dots.
- **Don't** add entrance animations, gradients, glows or status dots.
- **Don't** use primitive tokens or hex values in a component; `.cv-paper` is the one exception.
