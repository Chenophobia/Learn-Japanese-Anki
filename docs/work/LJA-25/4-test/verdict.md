All checks complete. No processes left running. Here is my verdict.

---

# Independent verification — LJA-25 (Talk works on iPhone and iPad)

## What I ran
- `sh scripts/gates.sh` → **exit 0** (`gates: ok`). Covers: `tsc --noEmit` strict, `biome ci`, `no-comments.sh`, the external-data-`unknown` grep, `knip`, `jscpd src` at threshold 0, and `npm test` (**1128/1128 pass**).
- `npm run docs` → **docs: ok (11 pages)**.
- Read the branch diff in full: `src/client/App.tsx`, `src/client/shell/Shell.tsx`, `src/client/pages/Talk.tsx`, `tools/verify/flows/responsive-talk.mjs`.
- Read `.verify-evidence/orchestrator-check.txt` + `responsive-talk.log` — the project check (`node tools/verify/drive.mjs all`) run outside the sandbox: **16/16 flows passed, exit 0**, including `[responsive-talk] PASS` and `[talk] PASS`.

I could not drive headless Chrome myself (sandbox blocks it, as expected), so the running-app evidence for done-checks 1–8 is the orchestrator's out-of-sandbox run, which the task authorises me to rely on.

## What I found
- **Done-checks 1–7** are each logged as passing at all six required sizes × light/dark in the orchestrator run; the mic-drift / contextmenu / selectstart / release-sends pass (steps 4 and 5) passed in the isolated-tab run. **Done-check 8** holds: `[talk] PASS` in the same run.
- **Subtraction is real and precedes addition:** the `max-h-[60vh]` magic cap became `flex-1 min-h-0`; the mic's `onPointerLeave` stop-wire was deleted (the actual drift-stops-recording cause) leaving only up/cancel; `VoiceCredit` moved before the form rather than a second copy added. The default Shell return branch is byte-identical to `main`.
- **Typing is clean:** the diff adds only `type RefObject`, `RefObject<HTMLDivElement | null>`, `useRef<HTMLButtonElement>`. No `any`, no `!`, no `as`, no `@ts-ignore`/`@ts-expect-error`. `setPointerCapture(event.pointerId)` needs no cast.
- **No TS/JS comments added.**
- **Notes match code:** design.md's option-3 flexbox pinning, the deleted `onPointerLeave`, the `w-32`/`touch-none`/`setPointerCapture` mic, the icon-only buttons and the `VoiceCredit` reorder all appear exactly as the diff shows. report.md note 6's `VoiceCredit`-before-form fix and note 9's `sleep(1000)` are present in the code and flow.
- **Docs match:** CHANGELOG's one Changed line is user-accurate; rationale.md's four new bullets match the code. `architecture.md`/`README.md` genuinely need no change — this is detail inside two files, not an ownership shift.

### Notes (do not block)
- **Minor near-duplicate in `Shell.tsx`:** the `fullHeight` branch repeats the `Header` + `main` + `revalidate-count` span structure of the default branch. It is short, deliberate (keeps every other route byte-identical, per the design note's rejected alternatives), and `jscpd` at threshold 0 does not flag it — acceptable, but it is the one spot that duplicates existing structure rather than parameterising it.
- The gitignored `.verify-evidence/` holds stale `viewport-talk-*` artifacts from the diagnostic renames described in report notes 5/8. They are not part of the branch (directory is `.gitignore`d) and do not affect the verdict.

## What I could not check
- The real pixel layout, `setPointerCapture`-over-touch-emulation survival, and `-webkit-touch-callout:none` on actual iOS Safari — no browser in the sandbox. I relied on the orchestrator's out-of-sandbox run, which exercised all of it except the WebKit-only callout property (unobservable in headless Chrome, as the build report states).

CHECK done-check 1: PASS - orchestrator run logs input/Hold-to-talk/Send within 16px of the bottom+safe-area and newest line in view at every size.
CHECK done-check 2: PASS - "every starter fits or is reachable by scrolling, page not wider than the screen" logged at all six sizes.
CHECK done-check 3: PASS - "the text box font is 16px, at least 16px" logged at every size.
CHECK done-check 4: PASS - "holding Hold to talk changes neither the row's nor the button's width" logged with before/after rect assertions.
CHECK done-check 5: PASS - 30px drift in four directions kept data-recording true, contextmenu/selectstart prevented, release added the user's line.
CHECK done-check 6: PASS - "title row fits with End and review / New talk at 44px" logged at 320px and 375px.
CHECK done-check 7: PASS - "the review is readable with no side scroll" logged at every size.
CHECK done-check 8: PASS - the existing `talk` flow shows `[talk] PASS` in the same run.
CHECK typing: PASS - diff adds no any, no non-null assertion, no type assertion, no ts-ignore/ts-expect-error.
CHECK comments: PASS - no comment added to any TypeScript or JavaScript file in the diff.
CHECK subtract: PASS - removed the max-h-[60vh] cap, deleted onPointerLeave, and moved VoiceCredit rather than adding a copy, before adding the flex layout.
CHECK lean: PASS - only a short, deliberate Shell branch near-duplicate that jscpd does not flag; no dead code left behind.
CHECK notes: PASS - design note and build report describe the code as written, including the VoiceCredit reorder and the mic-hold sleep.
CHECK docs: PASS - CHANGELOG and rationale.md are accurate and README/docs correctly need no change; docs gate exits 0.

VERDICT: PASS+NOTES
