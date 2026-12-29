---
version: alpha
name: "christophstach.dev — Terminal"
description: "Engineering-console design system with monospaced structure, phosphor-green accent, daylight and dark charcoal surfaces, and a fixed light A4 paper surface."
colors:
  primary: "#087a5e"
  on-primary: "#f5f7f7"
  primary-dim: "#065f45"
  primary-container: "#c7f9e6"
  on-primary-container: "#065f45"
  secondary: "#a14a08"
  error: "#b4232a"
  background: "#f5f7f7"
  surface: "#e9eded"
  on-surface: "#283133"
  on-surface-bright: "#0f1514"
  on-surface-dim: "#3b4547"
  on-surface-variant: "#586466"
  outline: "#7d8a8c"
  outline-dim: "#b0babb"
  outline-variant: "#d4dadb"
  dark:
    primary: "#34e6a3"
    on-primary: "#080b0a"
    primary-bright: "#6df2bd"
    primary-container: "#04130d"
    on-primary-container: "#6df2bd"
    secondary: "#ffb454"
    error: "#ff7b7b"
    background: "#080b0a"
    surface: "#0f1514"
    on-surface: "#d4dadb"
    on-surface-bright: "#f5f7f7"
    on-surface-variant: "#94a0a2"
  paper:
    surface: "#ffffff"
    on-surface: "#1b2321"
typography:
  headline-display:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: 3.75rem
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: -0.03em
  headline-lg:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: 2.4rem
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: -0.03em
  headline-md:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: 1.9rem
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: 1.5rem
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: -0.01em
  title-md:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: 1.0625rem
    fontWeight: 600
    lineHeight: 1.3
  title-sm:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: 0.95rem
    fontWeight: 600
    lineHeight: 1.3
  body-lg:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, -apple-system, sans-serif"
    fontSize: 1.0625rem
    fontWeight: 400
    lineHeight: 1.7
  body-md:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, -apple-system, sans-serif"
    fontSize: 0.95rem
    fontWeight: 400
    lineHeight: 1.7
  body-sm:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, -apple-system, sans-serif"
    fontSize: 0.8125rem
    fontWeight: 400
    lineHeight: 1.7
  label-md:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: 0.8125rem
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: 0.05em
  label-sm:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: 0.75rem
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: 0.05em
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
  container-max: 68rem
  content-max: 46rem
  header-height: 3.5rem
rounded:
  sm: 0.125rem
  md: 0.1875rem
  lg: 0.25rem
  full: 9999px
motion:
  state-change:
    duration: 130ms
    delay: 0ms
    timingFunction: ease
  surface-enter:
    duration: 600ms
    delay: 0ms
    timingFunction: ease
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2-5}"
  button-primary-hover:
    backgroundColor: "{colors.primary-dim}"
    textColor: "{colors.on-primary}"
  button-primary-dark:
    backgroundColor: "{colors.dark.primary}"
    textColor: "{colors.dark.on-primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2-5}"
  button-outline:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2-5}"
  button-outline-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.on-surface}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2-5}"
  chip-neutral:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface-dim}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: "{spacing.space-2}"
  chip-neutral-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.on-surface}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: "{spacing.space-2}"
  role-tag:
    backgroundColor: "{colors.primary-container}"
    textColor: "{colors.on-primary-container}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
    padding: "{spacing.space-2}"
  input:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2}"
  input-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2}"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.lg}"
    padding: "{spacing.space-5}"
  panel-dark:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.lg}"
    padding: "{spacing.space-5}"
  panel-title-dark:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.on-surface-bright}"
    typography: "{typography.title-sm}"
  panel-meta-dark:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.on-surface-variant}"
    typography: "{typography.label-sm}"
  status-warn:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.secondary}"
    typography: "{typography.body-sm}"
  status-warn-dark:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.secondary}"
    typography: "{typography.body-sm}"
  menu-item-danger:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.error}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2}"
  menu-item-danger-dark:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.error}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2}"
  icon-button:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface-variant}"
    rounded: "{rounded.md}"
    padding: "{spacing.space-2}"
  cv-paper:
    backgroundColor: "{colors.paper.surface}"
    textColor: "{colors.paper.on-surface}"
    typography: "{typography.paper-body}"
---

# Design System: christophstach.dev

## Overview

**Creative North Star: "The Engineering Console"**

`christophstach.dev` is the personal CV website and private job-search workspace of a senior software engineer. Public pages are read by recruiters and hiring engineers who scan quickly to evaluate experience and download a PDF CV. The private `/admin` workspace is a calm daily tool for one person managing CV content, applications, job postings, cover letters, and print pagination.

The visual identity pairs monospaced structural chrome, a single phosphor-green accent, cool charcoal-slate neutrals, and a faint engineering graph-paper grid. Because the terminal motif is the site's one strong statement, everything around it stays quiet and legible. The terminal shows through structure, hairlines, and sparse shell conventions—never as costume: no CRT scanlines, typing animations, ASCII art, or fake boot sequences.

The design system ships as layered (`@layer`) pure CSS in `@packages/ui/src/styles/index.css` (public and shared) and `@packages/ui/src/styles/admin.css` (loaded only by `AdminShell`), spanning three distinct surfaces:

| Surface                     | Character                                         | Theme                  |
| --------------------------- | ------------------------------------------------- | ---------------------- |
| Public (`/`, `/curriculum`) | Most expressive: terminal hero window, shell cues | Light and dark         |
| Admin (`/admin`)            | Calm work tool: bordered panels, native forms     | Light and dark         |
| Paper (CV, cover letter)    | Fixed printed A4 document with green accent only  | Always light (`white`) |

**Key Characteristics:**

- Two-tier token architecture in `@packages/ui/src/styles/tokens.css`: raw primitives under `:root` and purpose-named semantic aliases swapped under `.dark`.
- Monospace (`JetBrains Mono`) for structure and navigation; humanist sans (`IBM Plex Sans`) for reading.
- Flat hairline framing over shadows, crisp 2–4px corners, and high-contrast daylight and dark palettes verified against WCAG AA (4.5:1) and APCA.

## Colors

The palette is built on cool charcoal-slate neutrals with a slight green cast in dark surfaces (`#18201f`, `#0f1514`, `#080b0a`) and a phosphor-green primary accent tuned separately for daylight (`#087a5e`) and dark (`#34e6a3`) contrast.

### Semantic Roles (Light & Dark)

Components consume only semantic custom properties from `@packages/ui/src/styles/tokens.css` (never raw primitives or hex literals, except the fixed A4 print stylesheet).

| Role               | CSS Token                    | Light ("Daylight")        | Dark ("Phosphor")        | Usage                                              |
| ------------------ | ---------------------------- | ------------------------- | ------------------------ | -------------------------------------------------- |
| Page background    | `--color-bg`                 | `#f5f7f7`                 | `#080b0a`                | Root canvas behind the graph-paper grid            |
| Translucent bar    | `--color-bg-translucent`     | `rgb(245 247 247 / 0.82)` | `rgb(8 11 10 / 0.82)`    | Sticky public header backdrop                      |
| Raised surface     | `--color-surface`            | `#e9eded`                 | `#0f1514`                | Panels, cards, hero terminal, menus, sidebar       |
| Heading ink        | `--color-heading`            | `#0f1514`                 | `#f5f7f7`                | Headings, primary row titles, emphasis             |
| Body ink           | `--color-text`               | `#283133`                 | `#d4dadb`                | Primary reading copy and form values               |
| Secondary ink      | `--color-text-soft`          | `#3b4547`                 | `#b0babb`                | Subtitles, lead copy, navigation links             |
| Muted ink          | `--color-text-muted`         | `#586466`                 | `#94a0a2`                | Metadata, timestamps, field labels, hints          |
| Hairline border    | `--color-border`             | `#d4dadb`                 | `#18201f`                | Internal list dividers and subtle frames           |
| Structural border  | `--color-border-strong`      | `#b0babb`                 | `#283133`                | Panel, card, and terminal window outlines          |
| Control border     | `--color-border-control`     | `#7d8a8c`                 | `#586466`                | Inputs and outline buttons (≥ 3:1 vs. canvas)      |
| Section rule       | `--color-rule`               | `#7d8a8c`                 | `#586466`                | Header, footer, and section dividers               |
| Graph grid         | `--color-grid`               | `rgb(11 21 20 / 0.04)`    | `rgb(52 230 163 / 0.05)` | Subtle `3rem` background grid lines                |
| Primary accent     | `--color-accent`             | `#087a5e`                 | `#34e6a3`                | Primary actions, links, active states, success     |
| Accent strong      | `--color-accent-strong`      | `#065f45`                 | `#6df2bd`                | Primary button hover and brand hover               |
| Accent contrast    | `--color-accent-contrast`    | `#f5f7f7`                 | `#080b0a`                | Ink placed directly on `--color-accent`            |
| Accent subtle fill | `--color-accent-subtle-bg`   | `#c7f9e6`                 | `#04130d`                | Role tags, active admin nav items                  |
| Accent subtle ink  | `--color-accent-subtle-text` | `#065f45`                 | `#6df2bd`                | Ink placed on `--color-accent-subtle-bg`           |
| Signal (amber)     | `--color-signal`             | `#a14a08`                 | `#ffb454`                | Warnings, unsaved indicator, errors needing action |
| Danger (red)       | `--color-danger`             | `#b4232a`                 | `#ff7b7b`                | Destructive actions and invalid input outlines     |
| Focus ring         | `--color-ring`               | `rgb(8 122 94 / 0.3)`     | `rgb(52 230 163 / 0.3)`  | Outer focus halo on form controls                  |

### Data Visualization Palette

Categorical colors distinguish unordered series (such as collectors or job sources) without colliding with action green, warning amber, or destructive red. Each step is verified for 3:1 contrast against `--color-surface` and color-vision-deficiency separation in both modes.

| Series   | CSS Token            | Light     | Dark      |
| -------- | -------------------- | --------- | --------- |
| Series 1 | `--color-data-1`     | `#2a78d6` | `#3987e5` |
| Series 2 | `--color-data-2`     | `#d55181` | `#d55181` |
| Series 3 | `--color-data-3`     | `#6250d6` | `#9085e9` |
| Other    | `--color-data-other` | `#7d8a8c` | `#586466` |

### Paper Surface (A4 Print & Admin Preview)

Defined in `@packages/ui/src/styles/print.css` under `.cv-paper`. The sheet stays white in dark mode so muted print ink maintains ≥ 4.5:1 contrast.

- **Paper surface** (`--color-paper`): `#ffffff`
- **Primary print ink** (`--cv-text`): `#1b2321`
- **Secondary print ink** (`--cv-soft`): `#45504d`
- **Muted print ink** (`--cv-muted`): `#6b7672`
- **Print rule** (`--cv-rule` / `--color-paper-rule`): `#d6dcda`
- **Print accent** (`--cv-accent`): `#087a5e`

### Named Rules

- **The Meaning-First Color Rule.** Every chromatic color carries fixed semantics: phosphor green marks action and healthy state, amber marks attention or warnings, red marks deletion or invalid state, and muted blue/magenta/violet mark neutral data categories. No color is purely decorative.
- **The Dual-Mode Contrast Rule.** All small text—including accent, signal, and danger text—clears WCAG AA 4.5:1 on both `--color-bg` and `--color-surface` in light and dark modes; small muted text targets APCA Lc ≥ 45 (dark `--color-text-muted` uses `--slate-350` `#94a0a2` rather than `--slate-400`); control outlines clear 3:1 against the canvas.

## Typography

**Structure Font:** `JetBrains Mono` (fallback: `ui-monospace, "SFMono-Regular", "Menlo", monospace`) carries headings, labels, navigation, buttons, stat counters, and metadata.

**Reading Font:** `IBM Plex Sans` (fallback: `ui-sans-serif, system-ui, -apple-system, sans-serif`) carries long-form paragraphs, CV prose, bullet points, and form inputs.

Both families are self-hosted via Fontsource in `@packages/ui/src/styles/fonts.css` using static weights `400`, `500`, `600`, and `700` across `latin` and `latin-ext` subsets. Static weights are mandatory because headless Chromium prints variable font weights as Type3 outlines in PDFs, and the serverless Chromium runtime has no system fonts.

### Hierarchy

- **Display (`headline-display` / `--text-6xl`):** `JetBrains Mono` Bold (700), `3.75rem` (clamped from `2.4rem` via `clamp(var(--text-4xl), 6vw, var(--text-6xl))`), line-height `1.1`, tracking `-0.03em`. Hero name on `/`.
- **Page / Stat Headline (`headline-lg` / `--text-4xl`–`--text-5xl`):** `JetBrains Mono` Bold (700), `2.4rem`–`3rem`, line-height `1.0`–`1.1`, tracking `-0.03em`, `font-variant-numeric: tabular-nums` on stat counters.
- **Admin Page Title (`headline-md` / `--text-3xl`, mobile `--text-2xl`):** `JetBrains Mono` Bold (700), `1.9rem` (`1.5rem` below `40rem`), line-height `1.1`, tracking `-0.01em`, `overflow-wrap: anywhere`.
- **Entry & Card Titles (`title-md` / `--text-lg`, `title-sm` / `--text-base`):** `JetBrains Mono` SemiBold (600), `1.0625rem` (`1.3` leading) for timeline entries and `0.95rem` for panel and project titles.
- **Lead Body (`body-lg` / `--text-lg`):** `IBM Plex Sans` Regular (400), `1.0625rem`, line-height `1.7`, measure capped at `--content-max` (`46rem`).
- **Standard Body (`body-md` / `--text-base`):** `IBM Plex Sans` Regular (400), `0.95rem`, line-height `1.7`, `text-wrap: pretty`.
- **Secondary Body (`body-sm` / `--text-sm`):** `IBM Plex Sans` Regular (400), `0.8125rem`, line-height `1.7`. Descriptions, admin notes, and error text.
- **UI Labels & Controls (`label-md` / `--text-sm`):** `JetBrains Mono` Medium/SemiBold (500–600), `0.8125rem`, tracking `0.05em`. Buttons, section labels, field labels, and navigation links.
- **Metadata & Tags (`label-sm` / `--text-xs`):** `JetBrains Mono` Medium (500), `0.75rem`, tracking `0.05em`. Chips, role tags, timeline dates, panel row metadata, and footer chrome.
- **Paper Document (`paper-body` / `paper-label`):** Fixed `px` sizes scaled by `--cv-scale` (`13px` `IBM Plex Sans` body with `--cv-leading` ≥ `1.5`; `30px` name; `15px` job title; `11.5px` uppercase `JetBrains Mono` section headers; `10px`–`10.5px` mono metadata).

### Named Rules

- **The No All-Caps Web Rule.** Web UI labels, buttons, navigation, and headings never use `text-transform: uppercase`. Uppercase is reserved exclusively for printed `.cv__section-title` headings on A4 paper.

## Layout

Public pages sit in `.container` (`@packages/ui/src/styles/utilities.css`, max-width `68rem`, horizontal padding `1rem` expanding to `1.5rem` at `40rem`), while prose blocks cap line length at `--content-max` (`46rem`). The public header maintains a fixed height of `--header-height` (`3.5rem`).

Admin pages sit inside `AdminLayout` (`15rem` collapsible sidebar collapsing to a `3.75rem` icon rail at `48rem`, or a sticky horizontal top bar below `48rem`) and `.admin-page` (max-width `72rem`, padding `2.5rem 1.5rem 4rem`, expanding to `3rem` inline and top padding at `48rem`).

### Spacing Rhythm & Grid

- **Base unit:** `4px` (`0.25rem`), expressed through `--space-1` (`0.25rem`) up to `--space-16` (`4rem`), with half-steps at `--space-1-5` (`0.375rem`) and `--space-2-5` (`0.625rem`).
- **Background grid:** `body` renders faint `1px` orthogonal lines in `--color-grid` spaced at `var(--space-12)` (`3rem` × `3rem`). Print media strips the grid (`background-image: none; background-color: #ffffff`).
- **Breakpoints:** Mobile-first upward. Shared breakpoints are `40rem` (640px, tablet/two-column form fields and container padding) and `48rem` (768px, admin sidebar rail and 3-up result tiles). Page-specific splits occur at `56rem` (hero terminal + portrait), `64rem` (curriculum two-column timeline), `72rem` (CV editor split), and `84rem` (cover-letter live A4 preview).
- **Overflow safety:** Single-column grids use `minmax(0, 1fr)`, headings and admin notes apply `overflow-wrap: break-word` / `anywhere`, and `textarea.input` sets `contain: inline-size` with `field-sizing: content` so long strings never push a column past a 320px phone viewport.

### Named Rules

- **The Admin Panel Containment Rule.** The graph-paper grid belongs to the page background, never directly behind reading or data entry. Lists, stats, forms, and empty states sit inside a `.panel` on `--color-surface`; only `.admin-head` (breadcrumb path, title, subtitle, and top-right actions) rests directly on the gridded page canvas.

## Elevation & Depth

Hierarchy is established primarily through **tonal stepping** (`--color-bg` → `--color-surface`) and **1px hairline borders** (`--color-border`, `--color-border-strong`, `--color-border-control`, `--color-rule`), not drop shadows. Ordinary cards, stat tiles, project cards, and admin panels are completely flat.

### Shadow Vocabulary

- **Floating & Hero Elevation (`--shadow-lg`):**
  - Light: `0 16px 32px -12px rgb(11 21 20 / 0.14), 0 2px 6px -1px rgb(11 21 20 / 0.08)`
  - Dark: `0 16px 30px -10px rgb(0 0 0 / 0.5)`
  - Used strictly on floating layers (`AdminMenu`, `AdminTable` filter popovers, sticky `AdminSaveBar`) and the hero `.terminal` window.
- **Accent Glow (`--glow-accent`):**
  - Light: `0 0 0.35em color-mix(in srgb, var(--color-accent) 20%, transparent)`
  - Dark: `0 0 0.4em color-mix(in srgb, var(--color-accent) 55%, transparent)`
  - Used strictly on `.button--primary:hover`.
- **Paper Sheet Shadow (`--color-paper-shadow`):**
  - Light: `0 1px 2px rgb(11 21 20 / 0.06), 0 12px 32px -12px rgb(11 21 20 / 0.18)`
  - Dark: `0 0 0 1px rgb(255 255 255 / 0.04), 0 16px 40px -12px rgb(0 0 0 / 0.6)`
  - Used exclusively for A4 paper previews (`AdminPageSheets` and cover letter live preview).
- **Focus Halo:** `0 0 0 3px var(--color-ring)` paired with a `2px solid var(--color-accent)` `:focus-visible` outline on inputs and checkboxes.
- **Sticky Header Backdrop:** `background-color: var(--color-bg-translucent)` with `backdrop-filter: blur(8px)` at `z-index: var(--z-header)` (`20`).

### Named Rules

- **The Hairline Over Shadow Rule.** Never add drop shadows to ordinary panels, cards, or list rows. Reserve `--shadow-lg` for floating chrome and the hero terminal, and `--color-paper-shadow` for A4 paper previews.

## Shapes

The geometry is defined by **architectural crispness**. Corners barely soften the pixel edge so containers and controls read like precision console instruments rather than soft consumer cards.

- **Small (`--radius-sm`, `0.125rem` / `2px`):** Technology chips (`.chip--neutral`), checkboxes, timeline markers, and small avatars.
- **Medium (`--radius-md`, `0.1875rem` / `3px`):** Buttons, icon buttons, form inputs, navigation links, menu items, skip link, and stat tiles.
- **Large (`--radius-lg`, `0.25rem` / `4px`):** Outer containers—hero terminal window, portrait frame, contact card, project cards, admin `.panel`, `AdminMenu`, and `AdminSaveBar`.
- **Full (`--radius-full`, `9999px`):** Strictly limited to tiny indicators (`0.5rem` `.admin-status` / `.save-bar__dot`, `0.75rem` terminal dots) and `.role-tag` pills.

## Motion & Micro-interaction

Motion is crisp, directional, and subordinate to utility. Nothing loops and nothing moves purely to entertain.

- **State changes (`state-change` — `--duration-fast` `130ms`, `ease`):** Governs hover, focus, border, color, and active feedback on buttons, links, navigation items, checkboxes, and panel rows. Active buttons depress `translateY(1px)`.
- **Page & Scroll Entrance (`surface-enter` — `600ms`, `ease`):** On public pages only, first-paint hero elements rise in once (`0.75rem` → `0`, opacity `0` → `1`) via `.reveal` with staggered `animation-delay`. Below-the-fold sections tie the same `rise-in` keyframe to scroll position via `.reveal--scroll` (`animation-timeline: view()`, `animation-range: entry 0% entry 12rem`), falling back cleanly to static visibility where unsupported.
- **Admin restraint:** `/admin` never plays load-time entrance animations; only fast `130ms` state transitions (including sidebar width collapse) occur.
- **Reduced motion:** `@packages/ui/src/styles/base.css` collapses standard animations, transitions, and smooth scrolling under `@media (prefers-reduced-motion: reduce)`. Because scroll-driven animations ignore `animation-duration`, `@packages/ui/src/styles/components.css` explicitly disables `.reveal--scroll` with `animation: none`, and `AdminLayout` disables sidebar grid transitions.

## Voice & Content Strategy

- **Tone of voice:** Plain, specific, and direct. No filler, hype, or apologetic error copy.
- **Public surface voice:** Shell conventions appear only in structural chrome where they read as real commands or comments (`~/`, `$ whoami`, `./curriculum`, `stack --tree`, `// section`, `+` bullet markers, `$` outline button prompt). Narrative paragraphs stay ordinary sentences.
- **Admin surface voice:** Calm sentence case naming concrete outcomes (`New CV`, `Save changes`, `No CVs yet.`). The only shell touches are the `~/admin` path prefix and lowercase panel titles.
- **Paper surface voice:** Zero terminal wording, prompts, or comment markers (a `//` prefix in a PDF would pollute ATS text extraction).
- **Empty and error states:** Empty states sit inside `.panel__empty` so the page holds its structure. Errors state what failed and how to fix it without apologizing.
- **Dates and numbers:** ISO months formatted consistently via `formatMonth`; numeric stat readouts use `tabular-nums`.

## Components

Shared primitives live in `@packages/ui/src/styles/components.css`, `@packages/ui/src/styles/admin.css`, `@packages/ui/src/styles/forms.css`, and `@packages/ui/src/styles/print.css`. Promote any pattern shared by two or more views into the shared layer rather than duplicating module CSS.

### Buttons & Actions

- **Primary Button (`.button.button--primary`):** Solid phosphor fill (`--color-accent`), `--color-accent-contrast` ink, SemiBold `JetBrains Mono` (`0.8125rem`, `0.05em` tracking), `0.625rem 1rem` padding, `3px` radius, and a transparent `1px` border that makes it as high as an outline button. Hover shifts to `--color-accent-strong` with `--glow-accent`; active presses `1px` down; disabled drops to `0.55` opacity. Limit to at most one per view.
- **Outline Button (`.button.button--outline`):** Transparent/canvas background, `1px solid var(--color-border-control)`, `--color-text` ink, prefixed with an accent `$` prompt (`::before`). Hover turns border to `--color-accent` and text to `--color-heading`. Add `.button--icon` to drop the `$` prefix and tighten inline padding to `0.75rem` when an icon already names the action.
- **Icon Button (`.icon-button`):** Centered icon with `0.5rem` padding, `3px` radius, `--color-text-muted` ink shifting to `--color-hover` background and `--color-accent` ink on hover. Expands to `2.75rem` × `2.75rem` on `@media (pointer: coarse)` and always requires an `aria-label`.
- **Inline Link (`.text-link`):** `--color-accent` ink, Medium weight, `1px` underline offset `0.2em` at 40% opacity brightening to 100% on hover.

### Labels, Chips & Status

- **Section Label (`.section-label`):** `JetBrains Mono` SemiBold `0.8125rem` in `--color-accent` prefixed with muted `// ` via `::before`.
- **Technology Chip (`.chip.chip--neutral`):** Bracket-like crisp `2px` radius tag without a fill, in `--color-text-soft` ink with a `--color-border-strong` hairline border. Technologies are never green: the accent marks links and what is current.
- **Role Tag (`.role-tag`):** Full-pill (`9999px`) badge in `--color-accent-subtle-bg` / `--color-accent-subtle-text` marking a CV's public role (`primary`, `website`).
- **Status Indicator (`.admin-status`):** Inline flex row with a `0.5rem` circular dot (`--color-border-strong` neutral, `--color-accent` for `--ok`, `--color-signal` text and dot for `--warn`).

### Form Controls

- **Field Wrapper (`.field`):** Vertical grid (`0.375rem` gap) with a monospaced muted `.field__label` above a full-width native control and optional `.field__hint` below. Use `.field--wide` to span both columns of a form grid at `≥ 40rem`.
- **Text Inputs, Selects & Textareas (`.input`):** Native controls stripped of OS chrome (`appearance: none`), `1px solid var(--color-border-control)`, `3px` radius, `--color-bg` fill, `0.5rem 0.75rem` padding. `:focus-visible` shows a `2px` accent outline plus `3px` `--color-ring` halo; `:user-invalid` shifts border to `--color-danger`; `:autofill` preserves theme ink and background; `select.input` draws a themed dual-gradient chevron; `textarea.input` auto-sizes vertically with `contain: inline-size`.
- **Checkboxes (`input[type="checkbox"]`):** `1rem` square (`2px` radius) that fills with `--color-accent` and reveals a masked checkmark in `--color-accent-contrast` when checked. Reverts cleanly to native controls under `@media (forced-colors: active)`.

### Admin Surfaces & Floating Chrome

- **Panel (`.panel`):** `1px solid var(--color-border-strong)`, `4px` radius, `--color-surface` fill, `minmax(0, 1fr)` grid. Structured into `.panel__head` (title, optional note, right-aligned `.panel__end`), `.panel__body` (`1.25rem` padding), `.panel__rows` (full-row `.panel-row` links with inset `-2px` focus outlines), or `.panel__empty`.
- **Floating Menu (`AdminMenu`) & Save Bar (`AdminSaveBar`):** Elevated with `--shadow-lg` on `--color-surface` with `4px` radius; destructive menu actions use `--color-danger`; the sticky save bar pairs an amber `--color-signal` dot with monospace dirty-state text.

### Signature Components & Icons

- **Hero Terminal Window (`.terminal`):** Elevated `--color-surface` frame (`--shadow-lg`, `4px` radius) with a `--color-bg` title bar, three status dots (first in `--color-accent`), monospace path, `$` command prompts, and, inside the window, a grayscale square portrait of at most `16rem` (its source is 272px wide) to the right of the text, or below it under `56rem`.
- **CV Timeline (`CvTimeline`):** Dashed left rail (`--color-border-strong`), `2rem` square markers (`2px` radius, current role filled with `--color-accent`), monospace metadata separated by `//`, and bullets with a muted `+`. Hyphenated words in a title stay on one line.
- **Result Tiles (`HomeResults`):** Three flat `--color-surface` tiles, each a `--text-4xl` mono figure above a phrase in the reading font that says what it measures. No icons, sparklines or counting up. The figures come from the curriculum and keep its `~`.
- **Contact Card (`HomeContactCta`):** Email leads with outline buttons; the curriculum, CV, LinkedIn and GitHub follow below a hairline as `.text-link` with an icon. Every action is at least `2.75rem` high.
- **A4 Print Document (`.cv-paper`):** Fixed-light document rendered by `CvDocument` and `CoverLetterDocument` using layout steps (`--cv-space`, `--cv-scale`) and CSS pagination rules (`break-inside: avoid`, `break-after: avoid`).
- **Icons:** Inlined Tabler SVG paths in `@packages/ui/src/components/icons.tsx`—no runtime icon library ships. Decorative icons carry `aria-hidden="true"`.

## Do's and Don'ts

### Do:

- **Do** consume only semantic CSS custom properties from `@packages/ui/src/styles/tokens.css` in components so light and dark themes switch automatically.
- **Do** reuse shared classes in `@packages/ui/src/styles/components.css` and `@packages/ui/src/styles/admin.css` before inventing module-local styles, and promote patterns shared by two components.
- **Do** keep at most one `.button--primary` per view.
- **Do** place all `/admin` lists, stats, forms, and empty states inside a `.panel` above the graph-paper background.
- **Do** verify every UI change in light mode, dark mode, and mobile width (`320px`–`40rem`) with `minmax(0, 1fr)` and `overflow-wrap` preventing horizontal overflow.
- **Do** keep keyboard `:focus-visible` outlines visible everywhere (using `outline-offset: -2px` on full-bleed rows and menu items) and preserve `.skip-link` in every layout.
- **Do** validate any new data-palette color in both themes for 3:1 contrast against `--color-surface` and color-blind separation, and include a legend on multi-series charts.
- **Do** restrict PDF and print typography exclusively to self-hosted static `JetBrains Mono` and `IBM Plex Sans` weights (`400`–`700`).

### Don't:

- **Don't** reference primitive tokens (`--slate-*`, `--phosphor-*`, `--amber-*`, `--red-*`) or raw hex values inside web components (`.cv-paper` is the single exception).
- **Don't** add CRT scanlines, typing animations, ASCII art, fake boot sequences, or purely decorative colors.
- **Don't** use `text-transform: uppercase` on web UI labels, buttons, or headings (printed `.cv__section-title` is the sole exception).
- **Don't** apply drop shadows to ordinary panels, cards, or list rows.
- **Don't** animate `/admin` views on page load or forget the explicit `@media (prefers-reduced-motion: reduce)` override for scroll-driven animations.
- **Don't** tune CSS spacing in `CvDocument.module.css` to manually nudge PDF page breaks; pagination is controlled by layout steps and CSS break rules.
- **Don't** restyle native form controls per component when `.field` and `.input` already cover the control.
