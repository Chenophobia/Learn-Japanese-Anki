# LJA-24 design

## Found
- `Shell.tsx`: `<header>` (sticky top-0) then a plain block `<main>`; the whole document scrolls. `BottomActionBar.tsx` is `sticky bottom-0` inside `main`, used by `Study.tsx`, `Practice.tsx`'s `PracticeRound`, `ListeningRound.tsx`, `SentenceRound.tsx`.
- Root cause of the landscape bug: `StudyCard.tsx`'s `FACE` class bumps size at the **width** breakpoint `sm:` (640px) — `text-8xl sm:text-9xl`, `min-h-64 sm:min-h-80`, `p-6 sm:p-10`. A landscape phone (844×390) is wide but short, so it gets the *biggest* card (320px+ floor, 128px glyphs) exactly when height is tightest. When the page's total content is shorter than the viewport, `sticky bottom-0` never engages (it only sticks once normal flow would scroll it past the viewport edge) — so the bar renders in its normal-flow position right after the card, and the dead space ends up below the bar instead of the bar sitting at the true bottom. On a card taller than the viewport the sticky element's stuck range is computed against a container most of which is already off-screen, which is what lets the 3D-transformed card paint over it.
- `BottomActionBar` is the one shared primitive for all four surfaces (Study, Practice cards, Listening, Sentences); `CardStack`/`StudyCard` is shared by Study and Practice cards only.
- `static/audio/manifest.json` (Vite's `publicDir`) already ships real recordings for ~640 texts, including every base hiragana character — enough to drive Listening mode in a new verify flow without fabricating an audio fixture.

## Shapes considered
1. Keep `sticky`/scrolling document, only retune sizes with height media queries. Rejected: doesn't fix the "bar floats mid-screen, dead space below it" case (nothing absorbs leftover space into the card), and leaves the sticky/3D stacking race on landscape.
2. JS-measured height (ResizeObserver sizing the card to its slot). Rejected: a new runtime mechanism for something flexbox already does.
3. **Chosen**: lock the page to the viewport (`h-dvh` column: header, then `main` as `flex-1 min-h-0 overflow-y-auto flex flex-col`), make `BottomActionBar` a normal flex child with `mt-auto` instead of `sticky bottom-0` (it pins to the bottom of whatever precedes it, grower or not), and give the Study/Practice-cards content a `flex-1 min-h-0` wrapper around `CardStack` + the lines under it so the card absorbs the leftover space instead of blank margin doing it. Replace `StudyCard`'s width-keyed `sm:` bump with a height-keyed `tall:` custom variant (`min-height: 700px`, which cleanly splits the ticket's own "tall" sizes — 844/1180/820 — from its "short" ones — 390/667) and drop the fixed `min-h-64/80` floor (replaced by `h-full`), so the card's natural content size is what the five required sizes are checked against, not an arbitrary floor. `overflow-y-auto` on `main` stays only as a fallback for content this ticket doesn't resize (Stats/Talk/Map, or a genuinely too-small device).

## Removed or simplified
- Deletes the `sm:` width-based size bump from `StudyCard.tsx`'s `FACE`/`FrontFace` (replaced, not duplicated, by one height-based variant) and the `min-h-64 sm:min-h-80` floor entirely.
- `BottomActionBar` loses `sticky bottom-0`; `mt-auto` on a flex child is the same one-line idea at all four call sites instead of each surface needing its own spacer.
- Nothing else to remove: the four call sites keep the same props and children.

## Files
`src/client/shell/Shell.tsx`, `src/client/components/BottomActionBar.tsx`, `src/client/components/StudyCard.tsx`, `src/client/components/CardStack.tsx`, `src/client/pages/Study.tsx`, `src/client/pages/Practice.tsx`, `src/client/app.css` (new `tall` custom variant). New: `tools/verify/flows/responsive-cards.mjs`.

## Risks
- Headless Chrome cannot start in this sandbox, so none of the five sizes can be screenshotted here; the orchestrator's out-of-sandbox run is the real proof. The flex/height-variant math is reasoned by hand against each of the five heights, not measured.
- Locking `main` to `flex flex-col` is shell-wide, so it also touches Map/Stats/Talk layout; their own content and classes are unchanged and `overflow-y-auto` keeps them scrollable exactly as before, but this is the change with the widest blast radius and the one most worth re-checking against `stats.mjs`/`talk.mjs`/`map.mjs`/`responsive-shell.mjs`.
