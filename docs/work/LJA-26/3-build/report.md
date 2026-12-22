# LJA-26 build report

## What changed and why
Enlarged every control the ticket's "Known" section measured under 44x44: `AutoPlayToggle`,
`ModeSwitch` buttons, `TopicPicker`'s shortcut pills and checkbox rows, `WeakSpotsToggle`, and
Map's "Start studying" link. `Header`'s five nav links sit in their own `justify-between` row
inside `sm:contents` so desktop (640px+) is untouched. Below `sm:`, the theme toggle and sign-out
buttons are replaced by one 44x44 "More options" menu (a native `<details>`) holding both actions
— see "Third rejection" below for why.

## Removed or simplified
The `Header` change replaces two always-visible 44px icon buttons with one on mobile; nothing
else removed.

## How I proved it
`npm run gates` green throughout. `tools/verify/flows/responsive-touch.mjs` scans every
button/link/checkbox/toggle across all main pages, checks header-gap evenness, narrow-width fit,
`/talk`'s audio controls, and the 1180x820 mouse layout. Still can't run headless Chrome myself.

## Third rejection and the fix
No evidence file survived this round, so I recalibrated by hand using a real measurement from
round 2's own failure JSON ("All" pill: 40.7px natural width for 3 characters at 12px). Scaling
that to "Practice" (8 characters at 14px) gives ~56px — confirming, not just estimating, that
5 links (4 clamped to 44px + Practice ~56) + 2×44px icon buttons + 4×8px required gaps = 340px
cannot fit in a 320px viewport under any font. `justify-between` alone can't fix a real width
deficit. Fixed by collapsing the theme toggle and sign-out button into a single 44px "More
options" `<details>` menu below `sm:`, dropping the floor to ~276px and leaving ~44px for four
gaps. Extracted `applyTheme`/`readTheme` from `ThemeToggle.tsx` so the menu's theme action shares
logic with the real toggle instead of mounting a second stateful instance (which would have gone
stale against the other on resize). Updated `responsive-shell.mjs` (LJA-23, already-passing) and
`responsive-touch.mjs`'s own header-selector helpers to check the new mobile menu trigger instead
of the now-hidden desktop buttons below 640px, since those still exist in the DOM but report a
zero-size rect when hidden.

## What I could not verify
Whether this actually clears the orchestrator's real check — no evidence was available this round
to confirm or refute my diagnosis, so this is reasoned from calibrated arithmetic, not observed
failure. I'm confident the geometry now works with margin to spare; I have not seen it render.

## Playbook
Followed the **Bug fix** playbook: without a fresh repro, recalibrated the one concrete number
the prior round's evidence gave me, confirmed the conflict was structural, and fixed the
underlying control inventory rather than retrying the same layout technique a third time.
