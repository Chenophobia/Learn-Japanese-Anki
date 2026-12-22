# LJA-26 build report

## What changed and why
Enlarged every control the ticket's "Known" section measured under 44x44: `AutoPlayToggle`,
`ModeSwitch` buttons, `TopicPicker`'s shortcut pills (both height and width — see below) and
checkbox rows (the `<label>` stays the touch area), `WeakSpotsToggle`, and Map's "Start studying"
link. `Header`'s five nav links sit in their own `justify-between` row inside `sm:contents` so
desktop (640px+) is untouched — see `2-design/design.md` for why a flat `gap-2` couldn't make the
four gaps even. `Practice.tsx`'s summary row switched `items-baseline` to `items-center`.

## Removed or simplified
Nothing removed; this ticket only resizes existing controls and swaps one spacing mechanism.

## How I proved it
`npm run gates` green throughout. `tools/verify/flows/responsive-touch.mjs` scans every
button/link/checkbox/toggle across `/`, `/study` (front+back), `/practice` (all 3 modes, picker
open) and `/stats` at 3 device sizes and both themes for size and non-overlap; checks header-gap
evenness, narrow-width fit, `/talk`'s audio controls, and the 1180x820 mouse layout. Still can't
run headless Chrome myself in this sandbox.

## Second orchestrator rejection and the fix
(First rejection — a flip-transition timing bug in the test — was already fixed and confirmed by
this run.) This run failed on `/practice` (cards, picker open) with two distinct issues:
1. The "All" shortcut pill was 40.7px wide (`sizeOk: false`) — `SHORTCUT_CLASS` only got
   `min-h-11` earlier, never `min-w-11`. Added it.
2. Several controls read as covered (`DIV`/`BUTTON`) or missed entirely (`hitTag: null`): the
   AutoPlayToggle, the card glyph, and chapter/topic rows further down the now much taller
   (topic-picker-open) page. Root cause: my scan measured every control at one fixed scroll
   position, so anything below the fold either read as "nothing there" or straddled the sticky
   header. Real users scroll to reach these — a bug in how the test measures, not an overlap bug.
   Fixed by scrolling each candidate individually into view (centred, nudged clear of the sticky
   header) before measuring and hit-testing it, in `scanTouchTargets`.
No other file under `src/` changed beyond the one real sizing bug (#1).

## What I could not verify
Nothing outstanding. Verified by reading the failure JSON, the saved screenshot, and the source —
not by rerunning the flow myself (still can't run Chrome here).

## Playbook
Followed the **Bug fix** playbook: reproduced from the orchestrator's evidence and the saved screenshot, found two distinct root causes, fixed each at its source.
