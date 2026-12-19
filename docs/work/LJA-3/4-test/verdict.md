## Verification report — LJA-3 (course map page)

**Goal:** the home page shows the user's place in the whole curriculum and sends them to study, matching the SvelteKit version.

### What I ran
- `sh scripts/gates.sh` → **green**: typecheck, biome, no-comments, knip, jscpd, **206/206 tests pass**, `gates: ok`.
- `node --experimental-strip-types --test test/server/http/app.test.ts` in isolation → **25/25 pass**, including both `GET /api/map` subtests (401 anonymous; 200 with chapters/counts and `cache-control: no-store`).
- Read `.verify-evidence/orchestrator-drive.txt` (browser flows; headless Chrome blocked in-sandbox, as expected) → **4/4 flows pass**. The `map` flow confirms done-check 1–5 live: heading + "Start studying" link + counts, four track headings once each in order (Alphabet, Kanji, Vocabulary, Grammar), 11 chapters numbered 01..11 / 50 units, exactly one open+outlined chapter, one current unit with pill + breathing dot and 49 "Locked" sr-only labels, and counts rolling `15 → 14` after an external rating + `visibilitychange`.
- Read every changed file and both author notes; checked for leftover processes (`none found`).

### What I found
- **Code matches the design note and build report.** `GET /api/map` is intercepted before the static/redirect fallback; POST routes were extracted into `handlePost` to stay under the complexity gate; `no-store` comes from `sendJson`'s default (`app.ts:62`) and is asserted by the test. The client imports the response shape with `import type` only (erased), and the link-click guard was pulled into `router.ts` as `navigateOnClick` and reused — the jscpd-at-0 and knip claims hold under the green gates.
- **No unsound escape hatches.** No `any`, no `!`, no `as`/type assertions added. `(body: MapData)` on `res.json()` is a parameter annotation, not an assertion. The rAF tween and `easeOutCubic` split (pure math in `src/shared/`, impure loop in the client) is clean and unit-tested.
- The reordered POST handling is behavior-preserving: unknown POST paths and non-GET/HEAD methods still 404, and `GET /api/map` is matched explicitly.

### What I could not check (browser blocked here; done honestly by the author too)
- **Done-check 6 — the course-complete state ("Every unit is done — nice work." + last chapter open) has no live or unit-test coverage.** It is only inference from `Map.tsx:116-133,159`. The logic reads correctly (when complete, `courseComplete && isLastChapter` opens the last chapter and no chapter is outlined), but nothing exercises it. A fresh verify user can't reach it, and no endpoint/component test seeds a fully-done curriculum. This is the one real gap; the report discloses it.
- **Done-check 4's "done" visuals** (accent connector segment after a done unit, muted dot) aren't live-exercised — a fresh user plus one rating never completes a unit. The connector logic (`connectorClass`, `UnitRow:41-63`) matches the spec by inspection, and `chapterProgress`'s `done` status is unit-tested, but the rendered "done" branch isn't driven. Disclosed in the report.
- I did not run a live `main.ts` server myself (env-export approval wall, as the author noted); the HTTP test suite exercises the same `handle()` over real `node:http` + SQLite, which I reran.

The one item worth flagging to a maintainer is step 6's absence of coverage — it's sound by inspection but unproven by any run. Everything else is verified and green.

VERDICT: PASS+NOTES
