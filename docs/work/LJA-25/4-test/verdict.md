All checks complete. No processes I started remain, and no app server holds ports 7660–7669. Here is my verdict.

---

# Independent verification — LJA-25 (Talk works on iPhone and iPad)

## What I ran
- `sh scripts/gates.sh` → **exit 0** (`gates: ok`). Covers `tsc --noEmit` strict, `biome ci`, `no-comments.sh`, the external-data-`unknown` grep, `knip`, `jscpd src`, and `npm test` → **1128/1128 pass, 0 fail**.
- Read the full branch diff: `src/client/App.tsx`, `src/client/shell/Shell.tsx`, `src/client/pages/Talk.tsx`, `tools/verify/flows/responsive-talk.mjs`, plus `CHANGELOG.md` and `docs/explanation/rationale.md`.
- Read the orchestrator's out-of-sandbox project check, `.verify-evidence/orchestrator-check.txt` (fresh, Dec 22 07:57, with `responsive-talk.log`/`talk.log`): `node tools/verify/drive.mjs all` → **17 flows passed, exit 0**, including `[responsive-talk] PASS` and `[talk] PASS`.
- Grepped the diff for escape hatches and TS/JS comments.

Headless Chrome is blocked in this sandbox, as expected, so I did not drive the running app myself. The task authorises me to rely on the orchestrator's saved run for the live done-check evidence; that run exercises done-checks 1–7 across all six sizes × light/dark (`responsive-talk`) and done-check 8 (`talk`).

## What I found
- **Done-checks 1–8** hold on the running app per the orchestrator run: `responsive-talk` covers the bottom-pinned footer within 16px+safe-area, the self-scrolling log kept at the newest line, starters reachable, ≥16px input font, the 320/375 title row with 44px targets, the drift-tolerant mic hold with `contextmenu`/`selectstart` suppressed and release-sends, and a readable review; `talk` PASS covers step 8.
- **Typing is sound.** The diff adds only `type RefObject`, `RefObject<HTMLDivElement | null>` and typed `useRef`. No `any`, no `!`, no `as` (beyond none), no `@ts-ignore`/`@ts-expect-error`. `event.currentTarget.setPointerCapture(event.pointerId)` is a plain DOM call, no cast.
- **No comments** added to any TS/TSX. The only diff line containing `as`/`//`-like text is a `log(...)` string literal.
- **Subtraction precedes addition, and is real.** The `max-h-[60vh]` magic cap became `flex-1 min-h-0`; the mic's `onPointerLeave` stop-wire was deleted (the actual drift-stops-recording cause) leaving up/cancel; `VoiceCredit` was *moved* before the form, not duplicated; `VoiceCredit.tsx` itself (shared with the card-audio panel) was untouched. The new flow reuses `lib/devices.mjs`, `lib/cdp.mjs`, `lib/harness.mjs` and the three stand-in servers rather than re-rolling them.
- **Notes and docs match the code.** Design note and build report describe the real wiring (flex column through `Shell({ fullHeight })`, pointer capture, icon-only buttons, `VoiceCredit` reorder). The rationale's `fullHeight` bullet correctly reflects the post-merge state (every route shares the `h-dvh flex-col` frame; `fullHeight` only drops `main`'s bottom padding), and the CHANGELOG line is accurate.

### Non-blocking note
- `src/client/shell/Shell.tsx` now carries two near-identical return branches (outer `div` → `Header` → `main` → sr-only `span`), differing only in `overflow-hidden` and the padding shorthand (`p-4 sm:p-6` vs `px-4 pt-4 sm:px-6 sm:pt-6`). jscpd doesn't flag it because the class strings diverge, but a single return with conditional class strings would be leaner. Minor; the chosen shape is the one the design argued for and is correct.

## What I could not check
- The actual per-pixel layout and the `setPointerCapture`-over-touch-emulation behaviour — only the orchestrator's out-of-sandbox run exercises these; I confirmed its saved PASS output but did not drive Chrome myself.
- `-webkit-touch-callout: none` has no observable effect in headless Chrome (WebKit-only); real iOS Safari is the only confirmation, as the build report already states.

CHECK done-check 1: PASS - `responsive-talk` asserts input/mic/Send within 16px+safe-area of the bottom and the log scrolled to the newest line, across all six sizes × both themes, in the orchestrator run.
CHECK done-check 2: PASS - the flow's starter-reachability and page-width checks pass at every size in the orchestrator run.
CHECK done-check 3: PASS - the flow asserts the input's computed font-size ≥16px and the diff moves the input to `text-base`.
CHECK done-check 4: PASS - the mic button's fixed `w-32` and the flow's rect-stability assertion under label swap both pass.
CHECK done-check 5: PASS - the isolated-tab pass holds the mic, drifts ≤30px in four directions keeping `data-recording="true"`, suppresses `contextmenu`/`selectstart`, and release sends the clip.
CHECK done-check 6: PASS - the title row fits at 320/375 via icon-only End-and-review/New-talk with `min-h-11 min-w-11`; the flow's title-row-fit and 44px checks pass.
CHECK done-check 7: PASS - the flow's review-readability / no-side-scroll check passes at every size.
CHECK done-check 8: PASS - `[talk] PASS` in the same 17-flow orchestrator run.
CHECK typing: PASS - adds only typed refs; no `any`, no `!`, no unsound `as`, no ts-ignore/ts-expect-error.
CHECK comments: PASS - no comment added to any TypeScript/TSX file in the diff.
CHECK subtract: PASS - removed the `max-h-[60vh]` cap and the `onPointerLeave` stop-wire and moved (not copied) `VoiceCredit` before building on the simpler base.
CHECK lean: PASS - no dead code left and no new near-duplicate of existing logic; the only near-duplicate is Shell's two return frames, a minor noted cleanup, not dead or redundant code.
CHECK notes: PASS - design note and build report describe what the code actually does.
CHECK docs: PASS - CHANGELOG and rationale accurately describe the change and the post-merge Shell behaviour; nothing made untrue, nothing a reader needs is missing.

VERDICT: PASS+NOTES
