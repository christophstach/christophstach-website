# Proposal

## Why

The terminal look puts a costume between a recruiter and the facts: a drawn window, shell prompts, comment-style labels, and a border around everything. The page says "developer" before it says what Christoph has done. The strongest fact, one unbroken record from training to today's job, can only be read by scrolling the curriculum.

## What Changes

**Look (public pages and admin)**

- White paper, black without a hue, one typeface (Epilogue), hairline rules. One teal that means "current": the job held now, the open section, the focus ring.
- The terminal motif goes: window, prompts, `//` labels, `~/` paths, graph paper, mono text outside of code.
- Light, dark and system modes stay.

**Home page**

- The introduction shows the career to scale: every job and degree of the website CV as a bar on one time axis, the current job marked.
- The introduction's text is one sentence. The years and the web background stay on the page.
- Results are three large figures. The work history is a ruled list, the stack six plain lists under their written titles, contact a dark band with email first.

**Curriculum**

- Each entry has its dates and employer in a margin beside its bullets, instead of two columns of which one ran out. Technologies are plain text.

**Admin**

- Panels open on one rule instead of sitting in boxes. The overview has two columns: what asks for something, and what is only good to know.
- Labels are in sentence case.

**Caching**

- The home page now shows the website CV, so a write to that CV, or giving its role to another, also renews the cached home page.

**Not in this change**

- The printed CV and cover letters, CV content in the database, routes, the admin's features and the API contract.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `public-profile`: the introduction shows the career on a time axis, and says what is current.

## Impact

- `packages/ui`: tokens, fonts, all shared styles; the print styles keep their look with fonts and tokens of their own.
- `apps/web`: public and admin components and their CSS Modules, page texts, theme colors, the social card, component tests and the journey's nav label.
- `apps/api`: `public-paths.ts` adds the home page to the website CV's paths.
- One dependency, `@fontsource/epilogue`. `DESIGN.md` is rewritten.
