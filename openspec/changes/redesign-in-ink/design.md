# Design

## Context

See proposal.md for the motivation. Tokens, shared classes and CSS Modules already separate look from logic, so components keep their logic and semantic token names. The printed CV shares the site's root styles, and `hero.webp` is only 272×288 pixels.

## Goals / Non-Goals

**Goals:** a page led by facts; one system for site and admin; an unchanged PDF.

**Non-Goals:** new admin features, new content, a client script for the chart.

## Decisions

### The career chart is a list

`CareerChart` renders an `<ol>`: title, employer and dates as text, the bar as decoration (`aria-hidden`). `careerChart()` in `src/lib/career.ts` turns the entries into percentages on the server, inside the page's server function, so "now" can't differ between server and browser. It reads the website CV through the existing `websiteCv` operation; the contract doesn't change.

Alternative: an SVG. Its text would neither wrap nor scale on a phone.

### Color has one meaning

`--color-accent` marks what is current and the focus. Actions are ink: `--color-action` and `--color-action-contrast` are new, so buttons no longer borrow the accent. Amber and red stay in the admin for warnings and deletion.

### The paper keeps its own look

`print.css` imports the paper's fonts and pins the site tokens it inherits (`--color-accent`) to its own palette. Verified by comparing position, size, font and color of every element of `/cv-print` before and after.

### Open panels

`.panel` is a rule and a title; its content is flush with the page. A row shows hover by underlining its title, as a background would need an inset the page doesn't have.

## Risks / Trade-offs

- [The chart needs eight rows above the name] → Row height follows the viewport's height; checked at 1280×800, 1440×900 and on phones, where the name comes first.
- [The home page depends on the website CV] → Its writes renew the home page too.
- [Changed labels break tests that name them] → Only the expected texts change, never what a test checks.

## Migration Plan

A normal deployment; cached pages are keyed by build. Reverting the commits rolls it back.
