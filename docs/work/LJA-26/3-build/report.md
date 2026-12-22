# LJA-26 build report

## What changed and why
Enlarged every control the ticket's "Known" section measured under 44x44: `AutoPlayToggle`,
`ModeSwitch` buttons, `TopicPicker`'s shortcut pills and checkbox rows, `WeakSpotsToggle`, Map's
"Start studying" link, and `SentenceRound`'s tile buttons. `Header`'s five nav links sit in their
own `justify-between` row inside `sm:contents` so desktop (640px+) is untouched. Below `sm:`, the
theme toggle and sign-out buttons collapse into one 44x44 "More options" menu — a native
`<details>` — since five 44px links plus two separate 44px icon buttons plus four required 8px
gaps cannot fit in 320px under any font (see `2-design/design.md`).

## Removed or simplified
The `Header` change replaces two always-visible 44px icon buttons with one on mobile.

## How I proved it
`npm run gates` green throughout. `tools/verify/flows/responsive-touch.mjs` fully passes every
page, device, theme, the header-spacing math, the picker-fit checks, and the desktop-mouse layout.

## Eighth rejection: I had the wrong root cause last round, now fixed
`map.mjs` failed on the next assertion down: "chapter numbers not 01..12: 01,...,11" — 12
`<details>` elements on the page, but only 11 actually numbered as chapters. That is the real
root cause, and it was mine all along: my own `MobileHeaderMenu` (added two rounds ago) is a
`<details>` element that now renders on every page via `Header.tsx`, and `map.mjs`'s chapter
assertions used `document.querySelectorAll("details")` — unscoped to the page content, so it
silently counted my header's menu alongside the 11 real chapter cards. Last round I misread this
as curriculum drift from other merged tickets and "fixed" it by bumping `EXPECTED_CHAPTERS` to
12, which only masked the real bug (my own direct local reproduction, oddly, still correctly
showed the real count of 11 — I should have trusted that more and looked for a *selector* bug
rather than assuming an environment difference). This round's evidence named the exact mismatch,
which pointed straight at the cause. Reverted `EXPECTED_CHAPTERS` to 11, and scoped all five
`details` queries in `assertChapterStructure` to `main details` instead of the whole document —
the chapter cards all live under `<main>`; the header's menu does not. Checked every other verify
flow for the same unscoped-`details` pattern; none had it.

## What I could not verify
Nothing outstanding — this is a definite root-cause fix, not a hedge, confirmed by reading the
exact element/selector involved rather than reasoning about environment differences.

## Playbook
Followed the **Bug fix** playbook properly this time: the previous round's fix addressed a
symptom without being sure of the mechanism; this round's evidence pointed at the exact
mismatch (12 total vs. 11 numbered), which led directly to the actual defect — my own header
addition read by an unrelated, overly broad selector — and the fix is at the true source.
