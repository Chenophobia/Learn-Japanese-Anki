# LJA-3 build report: course map page

## What changed and why
- `src/server/http/app.ts`: new `GET /api/map` (401 signed-out, else chapters + queue counts via
  `chapterProgress`/`queueCounts`, no-store from `sendJson`'s default). Extracted the three POST
  routes into `handlePost` to keep `handle()` under the complexity gate.
- `src/server/progress.ts` / `src/server/queue.ts`: exported `ChapterProgress`/`UnitProgress` and
  added `QueueCounts`, so the client imports the response shape with `import type` (erased at
  build, no server code reaches the bundle — confirmed by `npm run build`'s output size).
- `src/client/pages/Map.tsx`: real page — fetches `/api/map` on mount and on `useRevalidate`,
  renders the Svelte page's markup 1:1 (track headings, chapter disclosures, unit path). A
  session-expiry 401 now sends the tab to `/login` instead of crashing on a missing `chapters` key.
- `src/client/components/{ProgressBar,RollingNumber}.tsx`: new. `RollingNumber` tweens via
  `requestAnimationFrame` using `easeOutCubic` (added to `src/shared/motion.ts`, next to
  `motionDuration`, and unit-tested) — same split as the Svelte version's pure-math/impure-DOM
  separation.
- `src/client/shell/router.ts` / `Header.tsx`: pulled the link-click modifier-key guard out of
  `Header.tsx` into `router.ts` as `navigateOnClick`, reused by the new "Start studying" link,
  to avoid duplicating it (jscpd runs at threshold 0 over `src/`).

## How I proved it
- `npm run gates` — green (typecheck, biome, no-comments, knip, jscpd, 206 tests).
- `npx tsc --noEmit` and `npm run build` both clean; build output confirms no server code leaked
  into the client bundle.
- New test: `describe("GET /api/map", ...)` in `test/server/http/app.test.ts` — 401 signed out,
  200 + chapters/counts + `no-store` signed in, against a real `node:http` server and real SQLite
  (`test/server/http/serve.ts`), i.e. the same "plain HTTP" path the sandbox note says works.
- New test: `easeOutCubic` boundary/deceleration checks in `test/shared/motion.test.ts`.
- New `tools/verify/flows/map.mjs` — signs in, checks steps 1-4 on a fresh verify user (heading,
  counts, track headings in order, 11 chapters/50 units, exactly one open+outlined chapter, the
  current unit's pill/breathing dot, locked units' screen-reader text), then for step 5 opens the
  server's own `app.db` directly (via `connect`/`nextQueueItem`/`recordReview`) to simulate a
  rating made elsewhere, fires `visibilitychange`, and asserts the rolled counts change.

## Gate failures and how I resolved them
- `noExcessiveCognitiveComplexity`: the units-map callback in `Map.tsx` hit 24 (max 15) — extracted
  it into a `UnitRow` component. `handle()` in `app.ts` hit 16 — extracted the POST dispatch into
  `handlePost`.
- `biome ci` formatting diffs after the edits above — fixed with `npx biome format --write .`.
- `knip` flagged `navigate` as an unused export after `Header.tsx` switched to `navigateOnClick` —
  dropped its `export` keyword (still used internally by `navigateOnClick` in the same file).

## What I could not verify
- `node tools/verify/drive.mjs` itself: headless Chrome cannot start in this sandbox, so
  `map.mjs` was written and reasoned through but not executed here; the orchestrator runs it and
  saves output to `.verify-evidence/orchestrator-drive.txt`, per the task instructions.
- A manual curl/HTTP smoke test against a live `node --experimental-strip-types src/server/main.ts`
  process: the sandbox requires approval for exporting env vars (`DATA_DIR`, etc.) needed to point
  the server at a throwaway database, and that approval wall is expected per the task instructions,
  so I didn't pursue it further. The `GET /api/map` test suite already exercises the identical
  `handle()` function over a real `node:http` server and real SQLite, which covers the same ground.
- The "done" unit visual state (accent connector line, muted dot) isn't exercised live by the verify
  flow, since a fresh verify user plus one rating never fully completes a unit (the curriculum's
  first unit has far more than one card). `chapterProgress`'s status transitions, including "done",
  are already unit-tested in `test/server/progress.test.ts`; the same JSX branch renders it.

Playbook: **Feature**, from `poteto-mode`.
