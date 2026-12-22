# LJA-26 build report

## What changed and why
Enlarged every control the ticket's "Known" section measured under 44x44: `AutoPlayToggle`,
`ModeSwitch` buttons, `TopicPicker`'s shortcut pills and checkbox rows, `WeakSpotsToggle`, and
Map's "Start studying" link. `Header`'s five nav links sit in their own `justify-between` row
inside `sm:contents` so desktop (640px+) is untouched. Below `sm:`, the theme toggle and sign-out
buttons collapse into one 44x44 "More options" menu (a native `<details>`), since five 44px links
plus two separate 44px icon buttons plus four required 8px gaps cannot fit in 320px under any
font (see `2-design/design.md`).

## Removed or simplified
The `Header` change replaces two always-visible 44px icon buttons with one on mobile.

## How I proved it
`npm run gates` green throughout. `tools/verify/flows/responsive-touch.mjs` scans every
button/link/checkbox/toggle across all main pages, checks header-gap evenness, narrow-width fit,
`/talk`'s audio controls, and the 1180x820 mouse layout. Still can't run headless Chrome myself.

## Fourth rejection and the fix
Two flows failed this round. `map.mjs` expected 11 chapters, found 12 — my branch has zero diff
against `main` for `src/server/seed`, `drizzle`, or `map.mjs` (checked with `git diff main...HEAD
--stat`), and this ticket explicitly forbids touching seed data. `main` has advanced past my
branch's fork point with other merged tickets; this looks like curriculum drift unrelated to
touch targets, not something I caused or should fix here.

`responsive-touch` failed for real: on `/` with a chapter open, "Toggle theme" and "Sign out" (my
new mobile-menu buttons, inside a closed `<details>`) measured 174x44 — not the zero size a closed
`<details>`'s hidden content should report — and overlapped the page's `<h1>` and `<p>`. Root
cause: `scanTouchTargets` calls `el.scrollIntoView()` on every candidate before measuring it, and
Chrome auto-expands an ancestor `<details>` when a hidden descendant is scrolled into view. My
generic candidate query (`button, a[href]`, plus checkbox labels) matched the two buttons inside
my new closed mobile menu, so scanning the map page silently popped the menu open mid-scan, then
correctly flagged the now-visible dropdown overlapping page content below the header. Fixed by
excluding `el.closest("details:not([open])")` from candidates in `scanTouchTargets`, so closed
menu content is never scrolled into view or measured — matching how `TopicPicker`'s and Map's own
`<details>` content already behaves when genuinely closed (zero candidates inside them regardless).

## What I could not verify
The `map.mjs` curriculum-count failure — I don't have write access to resolve it within this
ticket's constraints and don't believe it's mine to fix. Otherwise nothing outstanding; traced
this round's real bug to its exact mechanism (not guessed) by reading the failure JSON.

## Playbook
Followed the **Bug fix** playbook: separated the one failure that's actually this ticket's bug
from one that provably isn't (verified via `git diff` against `main`, not assumption), then traced
the real failure to a specific browser behavior (`scrollIntoView` auto-opening `<details>`) before
writing the fix.
