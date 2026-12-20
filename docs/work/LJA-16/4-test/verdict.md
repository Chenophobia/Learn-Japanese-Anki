Everything checks out. Docs pass (11 pages), gates pass (702 tests), the orchestrator's drive run passed all 10 flows including the new accuracy assertions. Here is my verdict.

---

# Independent verification — LJA-16 (best streak and accuracy trend)

## What I ran
- `sh scripts/gates.sh` → `gates: ok`, 702 tests pass, 0 fail.
- `npm run docs` → `docs: ok (11 pages)`.
- Read `.verify-evidence/orchestrator-drive.txt` → `drive: 10 flow(s) passed`, `exit 0` (I could not start headless Chrome in the sandbox; the orchestrator ran the browser flows).
- Read the full `src/server/stats.ts`, the diff of `src/shared/accuracy.ts`, `src/shared/api.ts`, `src/client/pages/Stats.tsx`, both test files, the verify flow, CHANGELOG.md, rationale.md, and the three work notes.
- Grepped the TS/TSX/JS diff for `any`, `as`, non-null `!`, `@ts-*`, `biome-ignore`, and `//` comments.
- Checked port 7670 and node processes.

## What I found
- **Logic is sound.** `bestStreak` is `longestRun` over the full-history day set (integer UTC-day indices, consecutive = +1), and current `streak` now derives from that same set — the two-pass `pastDaysInWindow` optimisation is genuinely removed, not left beside the new code. `accuracyByDay` groups review logs by `substr(reviewedAt,1,10)` (the same day boundary as the heatmap/streak), counts `rating >= 2` as correct (= not Again), takes the most recent 30 study days desc then reverses to ascending. Reviewless days are naturally skipped. No divide-by-zero (grouped rows always have ≥1 review).
- **Server function is read-only** — every statement in `userStats` is a `select`; loading Stats cannot mutate the database.
- **Evidence confirms the running behaviour**: fresh user shows best streak 0 + accuracy empty state; one rating ties best streak with "That's your current streak too" and renders 1 bar; seeded history grew to 17 bars (capped ≤30); tooltip read `2026-12-20: 100% · 1 review`; text alternative and comparison line present; at 320px `scrollWidth 254 < clientWidth 320` (no sideways scroll); light+dark screenshots saved; heatmap, retention, by-chapter flows still pass.
- **No escape hatches** added (all grep hits were string literals), **no TS/JS comments** added.
- **Subtract is real**: the conditional re-query and `pastDaysInWindow` are gone; `byDay`/`reviewsByDay` remain because the heatmap still needs them — not dead.
- **Notes and docs match the code**: design/report accurately describe the full-history streak set, the unfiltered-by-state accuracy, and the CSS-flex chart; the doc note's rationale bullets (last-30-review-days, accuracy counts every review unlike Retention) match `stats.ts`; CHANGELOG has one `### Changed` line ending `(LJA-16)`.
- The node on port 7670 (PID 32066) is the author's leftover smoke-test server, documented in the build report. I did not start it and left it untouched. I started no server myself; nothing of mine is left running.

## What I could not check
- The live login+browser Stats page myself (sandbox blocks headless Chrome); I relied on the orchestrator's `drive.mjs all` evidence, which exercised exactly these assertions and passed.
- The "fewer than 14 study days → window = `floor(n/2)`, insufficient below 2" rule is the author's generalisation of an ambiguous ticket clause, flagged as such in the notes; it is internally consistent and tested, so not a defect.

CHECK done-check 1: PASS - best streak tile shows longest-ever run on the same UTC day boundary and reads "That's your current streak too" when current equals best, seen in the drive run and the across-gap/equal server tests.
CHECK done-check 2: PASS - accuracy section charts the last 30 review days with `rating>=2` share, skipping reviewless days, confirmed by the mixed-rating and 30-cap tests and 17 bars in the drive run.
CHECK done-check 3: PASS - each bar is a focusable button whose tooltip read "2026-12-20: 100% · 1 review" and the sr-only alternative states latest/average/trend, seen in the drive run.
CHECK done-check 4: PASS - the comparison line rendered and reads "Not enough study days yet..." at 1 day, with 7-vs-7 and <14 shrink covered by accuracy tests.
CHECK done-check 5: PASS - fresh user shows the accuracy empty state and best streak 0, seen in drive step 1.
CHECK done-check 6: PASS - chart uses existing tokens, reshot in light and dark, and fits at 320px (scrollWidth 254 < 320) in the drive run.
CHECK done-check 7: PASS - heatmap, Day streak, Retention and by-chapter flows still pass unchanged in the drive run.
CHECK done-check 8: PASS - `userStats` issues only `select` statements, so loading Stats cannot write to the database.
CHECK typing: PASS - the diff adds no `any`, non-null assertion, type assertion, or `ts-*` directive; the one union uses a discriminated `kind` tag.
CHECK comments: PASS - no comment was added to any TypeScript or JavaScript file.
CHECK subtract: PASS - the two-pass streak optimisation (`pastDaysInWindow` and its conditional re-query) was removed before the new full-history logic was added.
CHECK lean: PASS - `longestRun`/`computeStreak` and the accuracy/recall queries are distinct in purpose, and the windowed `byDay` query still feeds the heatmap, so nothing is near-duplicate or dead.
CHECK notes: PASS - the design note and build report describe the code as written, including the removed optimisation and the unfiltered-by-state accuracy.
CHECK docs: PASS - `npm run docs` is green, the CHANGELOG and rationale edits match the code, and no page states anything the change made untrue.

VERDICT: PASS
