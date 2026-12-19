# LJA-3 design: course map page

## Found
`chapterProgress` (src/server/progress.ts) and `queueCounts` (src/server/queue.ts) are already
ported and tested; nothing in scheduling/progress math needs to change. `Map.tsx`, `Stats.tsx`,
`Study.tsx` are all stub pages with no data fetching yet, so this ticket sets the first
page-data-fetch convention. `app.ts` only has POST JSON routes (`/api/login`, `/api/theme`,
`/logout`); GET falls through to static assets then the page-redirect guard, so a GET API route
must be intercepted before that fallback. The SvelteKit source (`main:src/routes/+page.svelte`,
`+page.server.ts`, `$lib/components/{ProgressBar,RollingNumber}.svelte`) is the parity reference.
`app.css` already carries the `draw-down`/`breathe` keyframes and `.path-line`/`.path-dot-current`
classes the markup needs. No jsdom/happy-dom dependency exists, so component behavior beyond pure
math isn't unit-testable; the existing `RollingNumber.test.ts` precedent tests only the math.

## Shapes considered
- **Fetch-on-mount vs. a data-loading abstraction.** Login/Header already do plain
  `fetch` + `useState` with no router loader concept (no SvelteKit equivalent exists in this
  app). Added a loader lib would be premature for one page. Chose plain `fetch` in a `useEffect`,
  matching the one existing pattern in this codebase.
- **Where "another tab rated a card" lands in verify.** Study's rating UI doesn't exist yet
  (LJ-4). The flow instead opens the server's own sqlite file in `dataDir` and calls
  `recordReview` directly, then fires `visibilitychange`, mirroring the precedent in
  `shell-theme.mjs` for simulating tab refocus.
- **Tween implementation.** Svelte's `Tween` has no equivalent here. Wrote a small
  `requestAnimationFrame` hook using a shared, tested `easeOutCubic` (added next to
  `motionDuration` in `src/shared/motion.ts`) — the impure rAF loop stays in the client, the pure
  math stays in `src/shared/`, same split the Svelte version used.

## Chosen
Add `GET /api/map` to `app.ts` (401 if signed out, else the existing `sendJson`'s default
no-store). Export `ChapterProgress`/`UnitProgress` from `progress.ts` and add `QueueCounts` to
`queue.ts` so the client can import the response shape with `import type` (erased, no server code
reaches the bundle). `Map.tsx` fetches on mount and on `useRevalidate`, then renders the same
disclosure/path markup as the Svelte page. New `ProgressBar.tsx`/`RollingNumber.tsx` under
`src/client/components/`. Pulled `Header.tsx`'s link-click guard into `router.ts` as
`navigateOnClick`, reused by the new "Start studying" link, to avoid duplicating it (jscpd gate
runs at threshold 0).

## Files
`src/server/progress.ts`, `src/server/queue.ts`, `src/server/http/app.ts`, `src/shared/motion.ts`,
`src/client/pages/Map.tsx`, `src/client/components/ProgressBar.tsx`,
`src/client/components/RollingNumber.tsx`, `src/client/shell/router.ts`, `src/client/shell/Header.tsx`,
plus matching tests and `tools/verify/flows/map.mjs`.

## Risks
- React's one-way `open={...}` on `<details>` won't fight a user's manual toggle unless the
  derived value itself changes — same characteristic as the Svelte original, not a regression.
- The verify flow mutates the DB file directly instead of a second real browser tab; it proves the
  revalidate-on-refocus path, not a literal second tab, and the report will say so.
