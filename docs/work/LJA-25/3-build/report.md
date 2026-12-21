# LJA-25 build report

## What changed and why
Followed `2-design/design.md`.
- `src/client/shell/Shell.tsx`: added `fullHeight?: boolean`. When set, wraps `Header`+`main` in `flex h-dvh flex-col`; `main` becomes `flex-1 min-h-0 overflow-y-auto` with no bottom padding, letting a route reach the real viewport edges without JS measurement. Default path is unchanged.
- `src/client/App.tsx`: `<Shell fullHeight={path === "/talk"}>`.
- `src/client/pages/Talk.tsx`: active-talk root is `flex h-full min-h-0 flex-col`; title row `shrink-0` with 44px floors on End-and-review/New-talk; `TalkLog`'s `max-h-[60vh]` became `flex-1 min-h-0` (it now fills exactly the space between the title row and the footer); a `logRef` + effect scrolls to the bottom whenever turns/streaming text change (newest line in view, done-check 1). The footer is wrapped in a `shrink-0` div with `pb-[max(1rem,env(safe-area-inset-bottom))]`. The input moved to `text-base` (16px, stops iOS zoom-on-focus). The mic button: fixed `w-32` width (label swap can't resize it or push Send off screen), `touch-none`, `setPointerCapture` on `pointerdown`, `onPointerLeave` deleted (the actual cause of the "12px drift stops recording" bug — nothing held pointer capture before), `onContextMenu` prevented, a native `selectstart` listener prevented via ref+effect, `-webkit-touch-callout:none` added.
- `tools/verify/flows/responsive-talk.mjs` (new): starts its own stand-in Claude/VOICEVOX/Whisper servers plus a fresh app server (same pattern as `talk.mjs`), loops the six required sizes × light/dark, builds a seven-line talk, and asserts: input/mic/Send sit within 16px of the bottom edge + safe-area inset; the log genuinely overflows and stays scrolled to the newest line; starters fit or are scroll-reachable; the input's computed font-size is ≥16px; the title row fits at 320/375 with 44px targets; the review is readable with no side scroll. A separate isolated-tab pass grants the microphone permission, holds the mic, drifts the pointer up to 30px in four directions while asserting `data-recording` stays `"true"` and the mic/Send rects never move, then confirms `contextmenu`/`selectstart` are prevented and that releasing sends the clip. Screenshots at 390x844/844x390/820x1180/1180x820 for a six-line talk, the recording state, and the review.

## Removed or simplified
- Deleted the `max-h-[60vh]` magic cap on the talk log (see design.md).
- Deleted the mic button's `onPointerLeave` handler — three stop-wires collapsed to two (up, cancel) instead of patching around the spurious-leave bug.

## How it was proved
Ran everything `npm run gates` runs except the Chrome-dependent step (sandbox blocks headless Chrome): `npx tsc --noEmit` (clean), `npx biome ci .` (clean), `sh scripts/no-comments.sh` (clean), the external-data grep (no violations), `npx knip` (no new unused files/exports), `npx jscpd src ...` (0 duplicated lines — the gate only scans `src`, not `tools/verify`, so the new flow's local helpers, duplicated from `talk.mjs`/`responsive-shell.mjs` by established convention in that directory, don't trip it), `PORT=7670 npm test --silent` (1128/1128 pass).

## Could not verify
Everything that needs a real browser: the actual pixel layout at each of the six sizes, whether `setPointerCapture` plus Chrome's touch-emulation-over-mouse-events truly survives a 30px drift, whether `-webkit-touch-callout: none` has any effect (it's a non-standard WebKit/Safari property; Chrome doesn't implement it, so no computed-style check in headless Chrome can confirm it — real iOS Safari is the only way), and whether the new `responsive-talk.mjs` flow itself runs and passes under `node tools/verify/drive.mjs all`. Left to the orchestrator's out-of-sandbox check.

## Note for the previous rejection
The prior attempt in this branch's history made these same edits but the session was stopped before anything was committed, so the orchestrator correctly found no commit. This pass redid the same design from scratch (the working tree had reverted to `HEAD` by the time this pass started) and commits it.
