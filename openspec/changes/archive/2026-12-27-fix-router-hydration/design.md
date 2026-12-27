# Design

## Context

The server creates a memory router per URL. The client lazily initializes browserRouter inside resolveRouter. Existing axe tests mount RouterProvider with a fresh memory history.

## Goals / Non-Goals

Construct the client router before hydration. Preserve the current server URL, search and hash handling and Solid 2 startup.

## Diagnosis

The first diagnosis (the router's nodes take hydration ids from the page's owner) was incomplete: creating the router with `runWithOwner(null, ...)`, still inside App, passed in jsdom with eager routes, yet every real page lost its whole server-rendered body. Traced in Chrome on the production build:

- The ids match and the route chunks aren't missing: the server lists them per boundary (`_assets`), and Solid hydrates the root's `<Loading>` only once they are loaded.
- The router's constructor commits the server's matches (`primeRouterFromRegistry`) by writing to its stores. While hydration runs, Solid records the value from before each such write and serves it to everything that hydrates later. So when the boundary resumed after its chunks, the root's `Outlet` read an empty list of matches, rendered its fallback and claimed nothing. The next flush, no longer hydrating, rendered the page anew and removed the server's `<div>`.
- With eager routes nothing resumes later, which is why the first test missed it.

Text typed right after opening an editor was lost for the same reason. The admin's lists use plain links, so the editor opens as a new document: the text went into the server's field, and the replaced body took it away. Neither `useDraft` nor a late answer is involved: after a client navigation (`Link` in the sidebar) the field appears once, with its data, and typed text stayed even before the fix. Now the field is adopted and Solid replays the input into the draft.

The bug is older than this change: `App.tsx` at 27bc127 creates the router in the component body. Built into the same production bundle it replaces the body too, and in dev it halts with `REACTIVE_WRITE_IN_OWNED_SCOPE`.

## Decisions

Create the browser's router when `App.tsx` loads. The generated client entry imports App before it calls `hydrate()`, and the registry's inline script comes before the entry, so this is the moment TanStack's constructor is written for ("always before hydrate()"). There is no owner there either, so `runWithOwner` goes. `isServer` keeps the server from making one: its routers stay per request.

Not chosen: loading the matched chunks before `hydrate()` (the boundary still resumes later, as it waits for its own list), making routes eager (every visitor would load the admin), waiting in `clientSetup` (delays hydration and doesn't address the cause).

Use matching server and client builds of a test route fixture with a generated label/control pair and event handler, its pages lazy under a `<Loading>` like the site's. Load App only after the server's markup is there, hold the chunks back until hydration has started, retain node references and observe hydration diagnostics. The browser journey checks the real pages: every element with the server's `_hk` is still there after hydration on `/`, a cached `/curriculum` and an editor, and text typed at once is kept.

## Risks / Trade-offs

- Separate module environments can mask differences → use the production router factory in both and isolate singleton state between tests.
- The router is made on import → a browser test has to set the URL and the server's markup first, then import App.

## Migration Plan

Independent. Ship the regression tests with the change. Revert it if navigation regresses, retaining a reproducible case.
