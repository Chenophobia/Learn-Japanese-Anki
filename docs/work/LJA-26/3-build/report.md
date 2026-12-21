# LJA-26 build report

## What changed and why
Enlarged every control the ticket's "Known" section measured under 44x44: `AutoPlayToggle`,
`ModeSwitch` buttons, `TopicPicker`'s shortcut pills and checkbox rows (the `<label>` stays the
touch area), `WeakSpotsToggle`, and Map's "Start studying" link. `Header`'s five nav links now
sit in their own `justify-between` row inside `sm:contents` so desktop (640px+) is untouched —
see `2-design/design.md` for why a flat `gap-2` couldn't make the four gaps even. `Practice.tsx`'s
summary row switched `items-baseline` to `items-center` for the taller toggle.

## Removed or simplified
Nothing removed; this ticket only resizes existing controls and swaps one spacing mechanism for another.

## How I proved it
`npm run gates` green. Wrote `tools/verify/flows/responsive-touch.mjs`: seeds kana+vocab studied,
scans every button/link/checkbox/toggle across `/`, `/study` (front+back), `/practice` (all 3
modes, picker open) and `/stats` at 3 device sizes and both themes for size and non-overlap;
checks header-gap evenness at 5 widths, narrow-width fit, `/talk`'s audio controls, and the
1180x820 mouse layout. Couldn't run it myself (sandbox blocks headless Chrome) but confirmed it
builds, seeds, and starts the server first.

## Orchestrator rejection and the fix
First real-Chrome run failed `responsive-touch` on `/study` (back): "Play sound" was 44x44
(`sizeOk: true`) but its centre and inset points hit a `DIV`, not the button. Root cause: my
`revealStudyCard()` waited for the instant `aria-hidden` flip, not for `StudyCard`'s 300ms 3D
flip transition (`transition-transform duration-300`), so the scan ran mid-rotation and
`elementFromPoint` landed on an ancestor div. `card-audio.mjs` hits this same transition and
already waits 400ms (`FLIP_SETTLE_MS`) after revealing; added the identical wait. A timing bug in
the new test, not the product — that already-passing flow's own click on the button confirms it
was always reachable. No file under `src/` changed.

This run also resolved both risks the first report flagged unverified: the 320px header-gap
check passed, and Listening/Sentences showed real content. The other 15 flows stayed green.

## What I could not verify
Nothing outstanding; verified by tracing the failing assertion to the transition it raced against
and matching a proven wait pattern already in the codebase, not by rerunning the flow myself.

## Playbook
Followed the **Bug fix** playbook: reproduced from the orchestrator's evidence, found the root cause, applied the smallest fix an existing pattern already justified.
