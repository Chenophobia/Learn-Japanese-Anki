# LJA-24 build report

## What changed and why
- `Shell.tsx` locks the app to `h-dvh` (not `vh`, which iOS Safari's growing/shrinking toolbar would measure wrong); `<main>` is now `flex-1 min-h-0 overflow-y-auto flex flex-col`, so its children lay out as a flex column filling exactly the remaining viewport height, with `overflow-y-auto` kept only as a fallback.
- `BottomActionBar.tsx` drops `sticky bottom-0` for `mt-auto` (plus `shrink-0`), and gets `data-testid="action-bar"` for the new verify flow. As a flex child it now pins to the true bottom of whatever precedes it, with or without a grower above it — this is what stops the bar from floating mid-screen on tall layouts and stops the sticky-vs-3D-transform race on a landscape card taller than the viewport.
- `Study.tsx` and `PracticeRound` in `Practice.tsx` wrap `CardStack` (and the lines under it — voice credit, missed line, practice notice) in a `data-testid="card-area"` `flex min-h-0 flex-1 flex-col`, with `CardStack` itself in an inner `flex-1 min-h-0` wrapper, so the card absorbs the leftover space instead of blank margin doing it.
- `CardStack.tsx` and `StudyCard.tsx`: every ancestor div in the chain down to the card's rounded-border faces (`grid h-full grid-rows-1` at each grid level, `h-full` on the `col-start-1 row-start-1` slide wrapper) now propagates height instead of stopping at the content's own min-content size. `FACE`'s `min-h-64 sm:min-h-80` floor is gone, replaced by `h-full`.
- `FACE`/`FrontFace`'s `sm:` (640px width) bump to the biggest glyph size and padding is replaced by a new `tall:` variant (`app.css`, `@media (min-height: 700px)`), because the real bug was a landscape phone (844 wide, 390 tall) getting the *biggest* card exactly when height is tightest — the bump needed to key off height, not width. 700px cleanly splits the ticket's own five sizes into its "tall" group (844/1180/820) and "short" group (390/667).

## Removed or simplified
- `sm:` on `StudyCard.tsx`'s size/padding classes is gone outright, replaced (not duplicated) by `tall:`.
- `BottomActionBar`'s `sticky bottom-0` is gone; `mt-auto` does the same job as a plain flex rule at all four call sites (Study, Practice cards, Listening, Sentences) instead of each needing its own spacer.

## How I proved it
- `npm run gates` is green (typecheck, biome, no-comments, the `JSON.parse`/`.json()` scan, knip, jscpd, and all 1128 tests).
- Added `tools/verify/flows/responsive-cards.mjs`, covering the ticket's five sizes in light and dark theme: the action bar's onscreen/uncovered/inset state on `/study` and `/practice` (cards, sentences, listening) before and after revealing; no dead band above the bar on the three tall sizes; no scrolling needed to reach the bar on the two short ones. It seeds its own user directly (kana + vocab + grammar learned) and reuses the real `static/audio/manifest.json` recordings already shipped for the seed's hiragana, rather than fabricating an audio fixture.
- Headless Chrome cannot start in this sandbox, so this flow (and the five pre-existing flows that touch these pages — `study`, `practice`, `practice-listening`, `practice-sentences`, `practice-weak-spots` — plus the shell-wide `responsive-shell`, `stats`, `talk`, `map`) could not be run here. I read each of `stats.mjs`, `talk.mjs`, and `map.mjs` end to end: none of them depend on `main` being a plain block or on document-level (vs. `main`-level) scrolling, so the shell-wide `flex flex-col`/`overflow-y-auto` change should not affect them, but this is reasoned, not measured.

## Gate failures and how I resolved them
- Biome's formatter flagged line-wrapping in the new flow file (long import list, long `throw new Error(...)` calls, one multi-line arrow). Fixed with `npx biome check --write` on that one file; no manual overrides.

## What I could not verify
- None of the five required device sizes, either theme, or the safe-area-inset emulation — this sandbox cannot launch headless Chrome. The orchestrator's out-of-sandbox run of `node tools/verify/drive.mjs all` (saved to `.verify-evidence/orchestrator-check.txt`) is the real proof that the card actually fills/shrinks correctly and that the bar is never covered.
- Whether the longest real vocab/grammar back-face content (several stacked lines) stays uncut at 844×390 once the card's floor is removed — reasoned by hand (FACE has no `overflow-hidden`, so nothing literally clips; the risk is visual overlap, not clipping) but not rendered.

The cross-file layout chain (Shell → BottomActionBar → the two page wrappers → CardStack → StudyCard) was implemented and re-verified by a single continuously-reasoning owner, each step depending on the height-propagation decision made in the step before it.
