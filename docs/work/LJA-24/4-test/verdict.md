All 16 flow files exist and the orchestrator ran "16 flow(s) passed" (exit 0). No processes were left running (the gates background task completed; I started no server). Here is my verdict.

---

# Independent verification — LJA-24 (action bar always in reach, card fills/shrinks)

## What I ran
- `sh scripts/gates.sh` → **exit 0**, `gates: ok`, 1128/1128 tests pass.
- `node scripts/check-docs.mjs` → `docs: ok (11 pages)`.
- Read the orchestrator's out-of-sandbox check (`.verify-evidence/orchestrator-check.txt`): **`drive: 16 flow(s) passed`, `exit 0`**, including the new `responsive-cards` flow. `.verify-evidence/responsive-cards.log` shows PASS across all five sizes (375×667, 390×844, 844×390, 820×1180, 1180×820) in **both** light and dark, each confirming study, practice cards, sentences and listening keep the bar on screen and reachable. Screenshots present for study front/back, practice cards and a sentence round at each size.
- Reviewed the full diff (`src/client/`, the new `tools/verify/flows/responsive-cards.mjs`, `tools/verify/lib/devices.mjs`), design note and six-round build report.
- I could **not** drive the browser myself (sandbox blocks headless Chrome, as expected); the done-check verification rests on the orchestrator's authorized run.

## What I found
- **Gates and the project check both green.** The five pre-existing flows the ticket names (`study`, `practice`, `practice-listening`, `practice-sentences`, `practice-weak-spots`) are among the 16 that passed, so done-check 5 holds.
- **The flow's assertions map cleanly to the ticket:** `assertBarAnchored` (bottom edge within −1..16 px of screen bottom minus inset; bg reaches both edges), `assertButtons` (on-screen, `elementFromPoint` not covered, above bottom inset, inside side insets), `assertNoDeadGap` (>48 px band fails, tall sizes), `assertFitsWithoutScrolling` (short sizes). Sentences/Listening correctly use `checkFit: false` — the card-fill requirement is scoped to the card, and the bar-reachability check still runs.
- **Typing is clean** — no `any`, no non-null `!`, no `as` cast, no `@ts-ignore`/`@ts-expect-error` added; the clamp sizing is plain inline style objects.
- **No comments** added to any TS/JS/MJS.
- **Subtracts before adding:** the `sm:` width-keyed size bumps and the `min-h-64/sm:min-h-80` floor are deleted (replaced by `clamp(dvh)` and `h-full`/stretch), `sticky bottom-0`'s sole-mechanism role is replaced by `mt-auto`, and a redundant wrapper `<div>` was removed at both Study/Practice call sites. `app.css` is net-unchanged (the interim `tall` variant was added then removed; no remnants).
- **Lean:** `BottomActionBar` keeping both `mt-auto` and `sticky bottom-0` is not dead code — `sticky` only engages for overflowing Sentences/Listening content inside the now-bounded `main`; the orchestrator run exercised both. No near-duplicates.
- **Notes match the code:** the build report's rounds describe the exact mechanisms in the diff (grid-item stretch vs. explicit height, `dvh` vs `vh`, class-kept-for-selectors). The doc writer's CHANGELOG line and four rationale bullets are accurate and nothing in README/architecture is now untrue.

## What I could not check
- No browser here, so I did not personally observe any of the five sizes/themes or the safe-area insets — I relied on the orchestrator's run, which passed.
- **Done-check 3's "longest vocabulary and grammar faces"** sub-point is not deterministically forced: the flow clicks the first available card, not the longest-text one. The programmatic fit/no-gap checks held on every card actually shown (all sizes/themes), and `clamp(dvh)` sizing is uniform and the faces have no `overflow-hidden`, but the specific longest grammar/vocab back face is covered by screenshots only, not an explicit assertion. This matches the build report's own stated limitation; it is a residual visual risk, not a proven defect.

## Review checklist

CHECK done-check 1: PASS - orchestrator run shows the `/study` action bar anchored within 16 px of the bottom+inset with every button on-screen and uncovered, before and after reveal, at all five sizes in both themes.
CHECK done-check 2: PASS - the same held on `/practice` for Cards (Show answer → Next/Again soon), Sentences (Check → Next) and the Listening bar in the passing `responsive-cards` run.
CHECK done-check 3: PASS - `assertNoDeadGap` (≤48 px) held on the three tall sizes and `assertFitsWithoutScrolling` on the two short ones for every card shown; the "longest grammar/vocab face" sub-point is covered by screenshots and uniform clamp sizing only, not a forced assertion (noted).
CHECK done-check 4: PASS - with portrait bottom-34 and landscape 47/47/21 insets emulated, buttons sat above the bottom inset and inside the side insets while the bar background reached both screen edges.
CHECK done-check 5: PASS - the orchestrator's `16 flow(s) passed` includes `study`, `practice`, `practice-listening`, `practice-sentences` and `practice-weak-spots`.
CHECK typing: PASS - the diff adds no `any`, non-null assertion, type assertion, or ts-ignore/ts-expect-error.
CHECK comments: PASS - no comment was added to any TypeScript or JavaScript file in the diff.
CHECK subtract: PASS - deleted the `sm:` width size-bumps and the `min-h` floor, dropped `sticky`'s sole-mechanism role for `mt-auto`, and removed a redundant wrapper div at both call sites before adding.
CHECK lean: PASS - `BottomActionBar`'s retained `sticky bottom-0` still serves the overflowing Sentences/Listening case and no near-duplicate or dead layout code remains.
CHECK notes: PASS - the design note and build report describe the mechanisms actually in the diff, including the honestly-flagged residual uncertainty.
CHECK docs: PASS - `check-docs.mjs` is green and the CHANGELOG line plus rationale bullets accurately describe the shipped behaviour with nothing a reader now needs left out.

VERDICT: PASS+NOTES
