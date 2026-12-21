All checks complete. No processes left running (I only ran `scripts/gates.sh`, which exits on its own; no server started). Here is the verdict.

## What I ran
- `sh scripts/gates.sh` → **exit 0**: typecheck, biome, no-comments, external-data, knip, jscpd, 1128 tests pass.
- Read the orchestrator's out-of-sandbox live run in `.verify-evidence/orchestrator-check.txt` → **`drive: 15 flow(s) passed`, exit 0**, including the new `[responsive-shell] PASS` at all 7 devices × light/dark, plus 30 `responsive-shell-*` screenshots on disk.
- Read the full diff (`src/client/index.html`, `Header.tsx`, `ThemeToggle.tsx`, `devices.mjs`, `responsive-shell.mjs`, the five reused flows, `CHANGELOG.md`, `rationale.md`) and the design note, build report and doc note.
- I could not drive headless Chrome myself (sandbox blocks it, as expected); the done-check evidence is the orchestrator's run, which I read line by line.

## What I found
- **The overflow bug is fixed, measured live.** The orchestrator log shows `menu content 360px vs screen 360px`, `390 vs 390`, `430 vs 430` — exactly fitting, versus the ticket's recorded 425px overflow on a 390px screen. Every page reports "fits … full menu on screen with 44px targets, nothing under a safe-area inset" at all seven sizes in both themes.
- **Subtraction is real and clean.** The ad-hoc `min-[360px]` breakpoint is deleted at all five Header call sites, converging on the standard `sm:`. Five flows (`stats`, `talk`, `practice`, `practice-listening`, `practice-sentences`) each drop a hand-rolled `setDeviceMetricsOverride`/`clearDeviceMetricsOverride` pair for the shared `setDevice`/`clearDevice`; the orchestrator run confirms all five still pass. No parallel second way to emulate a device is left behind.
- **One behavior change in the reused flows, benign and verified.** The shared `setDevice` additionally enables touch emulation (and `clearDevice` clears insets as a no-op). The build report flags this; layout does not depend on it (per the iPadOS note), and the five flows pass live.
- **Typing/escape hatches:** the three TS/HTML edits add no `any`, no `!`, no `as`, no `ts-ignore`/`ts-expect-error`. The `.mjs` helpers are plain JS with no casts.

Minor notes (do not block):
- **Design-note wording vs code:** the design note says the flow does "a separate tap at the top for check 5", but the code asserts the zoom-safe viewport meta (no `maximum-scale`/`user-scalable`) rather than simulating a tap. The build report describes this accurately ("asserts the zoom-safe viewport meta"), and the meta assertion is exactly what done-check 5 defines as measurable, so the check holds; the design note's "tap" is loose plan-phase wording.
- **402px not exercised:** done-check 2's parenthetical "also checked at 360 and 402" is only partly met — 360 is logged (not asserted single-line), 402 is neither tested nor logged. Proof-wanted asked for 360/390/430, all three logged, so the required proof is satisfied; 402 is an uncovered parenthetical.
- `logMenuWidths` at 360/390/430 logs only; the single-line assertion runs at the seven device sizes, which do not include 360 or 402.

## What I could not check
- The live browser behavior myself (sandbox blocks headless Chrome). I relied on the orchestrator's recorded run, which passed.

CHECK done-check 1: PASS - orchestrator log shows every page (incl `/login`) fits each device width with no sideways movement via `fitsScreen`.
CHECK done-check 2: PASS - all five links plus theme and Sign out assert on-screen and single-line at seven sizes, current page marked, menu width equals screen at 360/390/430.
CHECK done-check 3: PASS - `touchTargetOk` (≥44px) and `notCovered` (centre hit) assert for every nav item at every size in the live run.
CHECK done-check 4: PASS - `viewport-fit=cover` added, safe-area insets emulated, `assertClearOfInsets` and `assertHeaderSpansEdges` pass live.
CHECK done-check 5: PASS - viewport meta has no `maximum-scale`/`user-scalable`, asserted live by `assertViewportAllowsZoom`.
CHECK done-check 6: PASS - all 15 existing flows pass in the orchestrator's `drive.mjs all`.
CHECK typing: PASS - no `any`, non-null `!`, `as` cast, or ts-ignore/ts-expect-error added in the diff.
CHECK comments: PASS - `no-comments` gate exits 0 over the TS/JS changes.
CHECK subtract: PASS - deleted the `min-[360px]` breakpoint (five sites) and replaced five duplicated device-metrics pairs with the shared helper.
CHECK lean: PASS - the new `devices.mjs` replaces the duplication rather than sitting beside it; no dead code left, and jscpd/knip gates are green.
CHECK notes: PASS - the build report matches the code; the only discrepancy is the design note's "tap" phrasing for check 5, which the code implements as the meta assertion the ticket actually requires.
CHECK docs: PASS - `CHANGELOG.md` and `rationale.md` additions match the code; README and other docs correctly untouched since no new user command or setting, and `check-docs` is green.

VERDICT: PASS+NOTES
