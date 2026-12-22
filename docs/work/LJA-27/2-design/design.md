# LJA-27 design

## Found
`StudyCard.tsx`'s `FACE` class has `min-h-11` (44px) and no `overflow`. Its rendered height comes entirely from the flex chain above it (`card-area` → `CardStack` → `StudyCard`, each `flex-1 min-h-0` / `grid-rows-1`), which hands the card whatever is left after its flex siblings (title line, optional `VoiceCredit`, Practice's extra "doesn't affect"/missed lines, the action bar) take their natural height. At 844x390/667x375 those siblings leave only 44-108px; content with `gap-6` and two fixed `text-sm` lines (example/mnemonic) needs more, and since `overflow` is visible all the way up to `main`'s `overflow-y-auto`, the extra paints outside the card instead of growing it — exactly the measured overlap with "Voice: …". `Talk.tsx`'s composer row (input/mic/Send) has no `min-h-11`, each lands at 36-42px; the input has no width floor so the fixed-width mic (`w-32`) + Send squeeze it to 131-148px, too narrow for "Type in Japanese…". `Login.tsx`'s button and "Keep me signed in" `<label>` are likewise unsized; `WeakSpotsToggle`/`TopicPicker` already use the "whole row is the target" `min-h-11` label pattern this ticket needs here too. `devices.mjs` has no 667x375 landscape entry the done-check needs.

## Shapes considered
1. Give `FACE` a bigger `min-h-[120px]` alone. Rejected: a min-height can only force the box bigger than the flex chain's "fair share"; past that point it overflows the unclipped chain into `main` and breaks the no-page-scroll rule the existing `responsive-cards` check already enforces at these sizes.
2. Grow the fair share first (free vertical budget from its flex siblings), keep a `120px` floor as a backstop, and make `FACE` itself `overflow-y-auto` so content still too tall for that floor scrolls inside the card instead of painting past it. Chose this: it matches the ticket's own escape hatch ("the inside of the card scrolls") and only touches the already-established `short:` variant (`max-height:499px`, exactly the two landscape phone heights) so upright/iPad layouts are untouched, per check 3.

## Files touched
`StudyCard.tsx` (`min-h-[120px]`, `overflow-y-auto`, `short:gap-2`), `VoiceCredit.tsx` and `Practice.tsx`'s "doesn't affect"/missed lines (`short:hidden` — the ticket explicitly permits hiding both under 500px tall), `Study.tsx`/`Practice.tsx` title lines (`short:mb-1`), `Talk.tsx` (composer `min-h-11`, shorter placeholder), `Login.tsx` (button `min-h-11`, remember-row `min-h-11` label), `tools/verify/lib/devices.mjs` (new landscape device), the three named verify flows (new checks).

## Removed or simplified
Nothing removable: every file above is a layout bug in otherwise-needed code, not dead weight. Reusing the existing `short:` variant and the `min-h-11`-label pattern (`WeakSpotsToggle.tsx`) instead of inventing a new breakpoint or touch-target convention is the simplification.

## Risks
Exact post-fix pixel heights at 844x390/667x375 can only be confirmed by rendering in a real browser, which this sandbox cannot start; hand-tallied budget (header + padding + title + action bar) leaves roughly 125-165px for the card after hiding the two secondary lines, clearing the 120px floor, but this is arithmetic, not a measurement — flagged for the orchestrator's run.
