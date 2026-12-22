# LJA-26 build report

## What changed and why
Enlarged every control the ticket's "Known" section measured under 44x44: `AutoPlayToggle`,
`ModeSwitch` buttons, `TopicPicker`'s shortcut pills and checkbox rows, `WeakSpotsToggle`, and
Map's "Start studying" link. `Header`'s five nav links sit in their own `justify-between` row
inside `sm:contents` so desktop (640px+) is untouched. Below `sm:`, the theme toggle and sign-out
buttons collapse into one 44x44 "More options" menu (a native `<details>`), since five 44px links
plus two separate 44px icon buttons plus four required 8px gaps cannot fit in 320px under any
font (see `2-design/design.md`). `SentenceRound`'s tile buttons (Sentences practice mode) grew
from 42px to 44px tall.

## Removed or simplified
The `Header` change replaces two always-visible 44px icon buttons with one on mobile.

## How I proved it
`npm run gates` green throughout. `tools/verify/flows/responsive-touch.mjs` scans every
button/link/checkbox/toggle across all main pages and modes, checks header-gap evenness,
narrow-width fit, `/talk`'s audio controls, and the 1180x820 mouse layout. Still can't run
headless Chrome myself.

## Fifth rejection and the fix
Two flows failed again. `map.mjs` still expects 11 chapters, finds 12 — unchanged from last
round, still zero diff between this branch and `main` for seed/migration/map.mjs, still outside
this ticket's scope and forbidden by its own constraints. Left alone again.

`responsive-touch` progressed past the mobile-menu bug (confirming that fix held) and found a
real, previously-unflagged one: in `/practice` Sentences mode, the sentence-building tile buttons
("飲みます", "水を", etc., in `SentenceRound.tsx`) measured 42px tall — `py-2` plus the app's
1.6 line-height landed 1.5px under the 43.5px threshold. Not in the ticket's "Known" list because
nobody had scanned Sentences mode's tiles before. Fixed with `min-h-11` the same way as every
other control in this ticket. Checked `ListeningRound.tsx`'s choice buttons too (`py-3`, ~50px) —
already compliant, matching the ticket's own note that listening choices are "already large
enough."

## What I could not verify
`map.mjs`'s curriculum-count failure, as before — not this ticket's to fix. Otherwise nothing
outstanding; the new finding was measured directly from the failure JSON, not guessed.

## Playbook
Followed the **Bug fix** playbook: confirmed the prior fix held (map progressed further through
the flow before failing), found the next real gap from the new failure's measured values, and
proactively checked the sibling component (`ListeningRound`) for the same shape of bug before
calling it done.
