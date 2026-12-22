# LJA-26 design

## Found
Undersized controls (all in `src/client`): `AutoPlayToggle` 32x32, `ModeSwitch` buttons ~32 tall,
`TopicPicker`'s shortcut pills ~26 tall, its chapter/topic checkbox rows ~20 tall with the row not
acting as the touch area, Map's "Start studying" link ~36 tall. `Header`'s nav only gets `gap-2`
at `sm:` (640px+); below that the five links butt together with zero gap because `min-w-11`
centers each label in a box sized to its own text, so short labels (Map, Stats, Talk) get visible
padding on both sides while "Practice" (the widest label) gets none — an inherently uneven gap,
not fixable by adding one uniform gap value on top.

## Shapes considered
1. Add a flat `gap` to the nav unconditionally. Rejected: a fixed gap stacks on top of already
   uneven per-label slack from `min-w-11` centering, so the four gaps stay unequal regardless of
   the gap's size (verified by hand: slack differs by ~8-11px between pairs, more than the 4px
   tolerance allows).
2. Detach touch target from visible glyph via an absolutely-positioned pseudo element, sized 44px
   independent of layout. Rejected: not reliably measurable by CDP (`getBoundingClientRect` can't
   target `::before`/`::after`), and risks touch-area overlap between short neighbors unless each
   gap is hand-tuned per pair — fragile without being able to render and measure locally.
3. Wrap the five links in their own flex row using `justify-between`, which makes the four gaps
   exactly equal by construction (not an estimate) and never overflows (it only ever spends
   whatever width is left over after the links' own minimum size). Keep that wrapper `sm:contents`
   so it vanishes above 640px, leaving today's desktop layout (`sm:gap-2` directly on `<nav>`)
   untouched, matching done-check item 6.

Chose (3). It guarantees consistency everywhere and growing-with-viewport gap size (well over 8px
at 360-430px by hand calculation); at the single tightest width, 320px, five 44px-minimum links
plus two 44px icon buttons leave only a few spare pixels for four gaps, which may land under 8px
there specifically — called out as a risk below since it can't be measured without a real browser.

## Files touched
`src/client/shell/Header.tsx`, `components/AutoPlayToggle.tsx`, `components/ModeSwitch.tsx`,
`components/TopicPicker.tsx`, `components/WeakSpotsToggle.tsx`, `pages/Map.tsx`,
`pages/Practice.tsx` (baseline→center alignment next to the now-taller `AutoPlayToggle`), new
`tools/verify/flows/responsive-touch.mjs`.

## Removed or simplified
Nothing to delete here — this ticket only enlarges existing touch targets and fixes a spacing
gap, it adds no parallel code path to later remove. The `Header` change replaces one layout
mechanism (uniform `min-w-11` centering) with another (an inner `justify-between` row) rather
than adding a second one alongside it.

## Risks
At exactly 320px wide, the arithmetic floor (5×44 links + 4×8 gaps + 44 theme + 44 sign-out = 340)
exceeds the viewport (320) if every link's natural text width were ≥44px; today's layout already
fits at 320 with zero link gap, which bounds "Practice" (the widest label) at ≤56px in the real
font, leaving at most ~12px of slack to split across four gaps (~3px each) — short of the 8px
target. `justify-between` alone could not fix this: it is a hard geometric conflict, not an
estimation error (confirmed from the orchestrator's own measured widths in round 2). Resolved in
round 3 by collapsing the theme toggle and sign-out into one 44px "More options" menu below the
`sm:` breakpoint (see `3-build/report.md`), which drops the floor to 276 and leaves ~44px for the
four gaps — comfortably over 8px with margin for error. Desktop (640px+) keeps both buttons
separate and unchanged, so done-check item 6 still holds.
