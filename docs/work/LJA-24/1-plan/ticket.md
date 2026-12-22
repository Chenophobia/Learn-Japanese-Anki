# Study and Practice buttons always in reach on phones and iPads

Depends on: LJA-23

## Goal
On a phone or an iPad, in either orientation, the buttons under a card (Show answer, the four ratings, Next, Again soon, Check) are always on screen at the bottom where a thumb reaches them. They are never hidden behind the card, and the card uses the space above them.

## Done-check (must be able to pass or fail)
Use LJA-23's device helper, with touch on, at 390x844, 375x667, 844x390, 820x1180 and 1180x820. Signed in with cards due, new cards available and practice cards, sentences and recordings to hear, in the light and the dark theme:
1. On `/study`, before and after the answer is shown, the action bar (Show answer, or Again, Hard, Good and Easy) is fully on screen without scrolling. It sits at the bottom of the screen: its bottom edge is within 16 px of the screen's bottom edge plus the bottom safe-area inset. Each button is not covered: the point at its centre hits that button, also while the card is turning over.
2. The same holds on `/practice` in Cards mode (Show answer, then Next and Again soon), in Sentences mode (Check, then what follows it), and for the bottom bar in Listening mode.
3. On tall screens (390x844, 820x1180, 1180x820) the card fills the height between the line above it and the action bar, so no empty band taller than 48 px is left between the card, the lines under it and the bar. On short screens (844x390, 375x667) the card shrinks so that the line above it, the whole card and the bar fit without scrolling. The card's front and back stay centred and are never cut off, with the longest vocabulary and grammar faces checked as well as kana.
4. With safe-area insets emulated (portrait: bottom 34; on its side: left 47, right 47, bottom 21), the bar's buttons sit above the bottom inset and inside the side insets, while the bar's background still reaches the screen's edges.
5. Rating, revealing, keyboard shortcuts and the card's turn and slide behave as before: the existing `study`, `practice`, `practice-listening`, `practice-sentences` and `practice-weak-spots` flows still pass.

## Proof wanted
- `npm run gates` output, green.
- A new flow `tools/verify/flows/responsive-cards.mjs` using `tools/verify/lib/devices.mjs`, passing in `node tools/verify/drive.mjs all`, covering steps 1 to 4, with screenshots of the study front, the study back, practice cards and a sentence round at each of the five sizes.

## Known
- Measured on 2026-12-21 with touch emulation. At 844x390 (an iPhone on its side) the card is taller than the screen. The bar that sticks to the bottom is then painted behind the card, which turns in 3D, so Show answer cannot be seen or tapped. At 390x844 and on both iPad sizes the bar sits right under the card, leaving the lower third to half of the screen empty.
- The same bar is used by Study, Practice cards, Listening and Sentences.
- Headless Chrome 159 accepts `Emulation.setSafeAreaInsetsOverride`. The page asks for `viewport-fit=cover` since LJA-23.
- Browsers measure the screen's height in more than one way. On iOS Safari the toolbars grow and shrink while the page scrolls, and a height taken from the largest screen can put the bar under the toolbar.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Do not touch `deploy/`, the Dockerfile's runtime layout, or anything under `data/`.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
