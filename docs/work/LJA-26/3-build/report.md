# LJA-26 build report

## What changed and why
Enlarged every control the ticket's "Known" section measured under 44x44: `AutoPlayToggle`,
`ModeSwitch` buttons, `TopicPicker`'s shortcut pills and checkbox rows, `WeakSpotsToggle`, Map's
"Start studying" link, and `SentenceRound`'s tile buttons. `Header`'s five nav links sit in their
own `justify-between` row inside `sm:contents` so desktop (640px+) is untouched. Below `sm:`, the
theme toggle and sign-out buttons collapse into one 44x44 "More options" menu, since five 44px
links plus two separate 44px icon buttons plus four required 8px gaps cannot fit in 320px under
any font (see `2-design/design.md`).

## Removed or simplified
The `Header` change replaces two always-visible 44px icon buttons with one on mobile.

## How I proved it
`npm run gates` green throughout. `tools/verify/flows/responsive-touch.mjs` scans every
button/link/checkbox/toggle across all main pages and modes, checks header-gap evenness,
narrow-width fit, `/talk`'s audio controls, and the 1180x820 mouse layout. Still can't run
headless Chrome myself.

## Sixth rejection: no new defect found, added instrumentation
`map.mjs`'s chapter-count failure did not recur this round (consistent with it being `main`
drift, not mine). `responsive-touch` still failed with no `.verify-evidence` surviving to show
where. I re-audited everything not yet exercised by a real run — the header-spacing math
(`assertHeaderEvenlySpaced`), the new `MOBILE_MENU_SEL` selector against the actual `Header.tsx`
markup (byte-for-byte match), `SentenceRound`'s tile fix (still applied correctly to both `pool`
and `placed` tiles), and the desktop/mouse checks — and found nothing wrong by static reading.
`run()` only logged once per full device/theme cycle (4 page scans) and once per whole
width-sweep loop, so a failure anywhere inside either gave no location information beyond what
`.verify-evidence` would have carried. Added a `log()` call after each of the 4 per-device page
scans and after each width in the header-spacing and picker-fit loops, so the next rejection (if
any) names the exact page/width that failed even without the JSON evidence file.

## What I could not verify
Whether `responsive-touch` now passes — no evidence was available to confirm or refute, and
static review found nothing further to fix. The added logging is there so the next report, if
there is one, states the failure location directly instead of requiring guesswork.

## Playbook
Followed the **Bug fix** playbook: when no repro evidence survives, the correct move per "add
instrumentation and read it as the code runs" is to improve observability rather than invent a
speculative fix for a defect I can't locate — so that's what shipped this round.
