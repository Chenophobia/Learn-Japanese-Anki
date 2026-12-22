# LJA-26 build report

## What changed and why
Enlarged every control the ticket's "Known" section measured under 44x44: `AutoPlayToggle`,
`ModeSwitch` buttons, `TopicPicker`'s shortcut pills and checkbox rows, `WeakSpotsToggle`, Map's
"Start studying" link, and `SentenceRound`'s tile buttons. `Header`'s five nav links sit in their
own `justify-between` row inside `sm:contents` so desktop (640px+) is untouched. Below `sm:`, the
theme toggle and sign-out buttons collapse into one 44x44 "More options" menu since five 44px
links plus two separate 44px icon buttons plus four required 8px gaps cannot fit in 320px under
any font (see `2-design/design.md`). The open topic picker's content now caps at `max-h-28` with
its own scroll, so it can never squeeze the practice card and action bar below usable size.

## Removed or simplified
`Header` replaces two always-visible 44px icon buttons with one on mobile.

## How I proved it
`npm run gates` green throughout. `tools/verify/flows/responsive-touch.mjs` checks every page,
device, theme, the header-spacing math, the picker-fit checks, and the desktop-mouse layout.

## Tenth rejection: my own prior fix made things worse, root-caused properly this time
Last round's `min-h-11` on `StudyCard`'s `FACE` fixed the undersized-card symptom but made the
real problem worse: the new evidence showed "Show answer" now covered at its centre and edges by
a `DIV` and another `BUTTON` — more overlap points than before, not fewer. Forcing the card to 44px
when the space `card-area` actually had left (after an 11-chapter topic picker took the rest) was
*less* than 44px meant the card now overflowed its flex allocation and bled into the action bar
below it, rather than quietly staying small. My floor fix treated the symptom; it didn't address
why there wasn't 44px of real room in the first place.

Root cause: the topic picker's open content (`TopicPicker.tsx`) has no height limit — eleven
chapters of checkboxes can consume arbitrary vertical space, and `main`'s new flex-column layout
(from the `main` merge) gives whatever's left to the practice card via `flex-1 min-h-0`. On a
short screen with the picker open, "whatever's left" can be less than a single button needs.
Capped the picker's open panel at `max-h-28` (112px) with its own `overflow-y-auto`, leaving a
comfortable, hand-checked margin (~100px, not just-enough) for the card and action bar on the
shortest tested screen (320x568), regardless of chapter count. Kept the `StudyCard` floor from
last round too — belt-and-suspenders now that there's genuinely room for it to matter rather than
fight the layout.

`responsive-cards.mjs` (LJA-24's own flow, `/study`, no topic picker, 844x390 landscape) is
unaffected by either change and still out of this ticket's scope, as established two rounds ago.

## What I could not verify
The exact pixel margins by device/theme — reasoned from measured component heights plus
documented padding/line-height values, not from rendering. Picked a cap with real margin (not a
razor's-edge fit) specifically because the previous attempt's margin turned out to be wrong.

## Playbook
Followed the **Bug fix** playbook: read the new evidence as a verdict on the *previous* fix (it
made the symptom move, not disappear), traced that to the real shortfall — no bound on the
picker's growth — and fixed the actual resource contention instead of pushing harder on the
control that was losing it.
