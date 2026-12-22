# Cards fit a phone held sideways, and the Talk and sign-in buttons are easy to tap

Version: fix
Preview: /study

## Goal
On a phone held sideways the whole flashcard (word, reading, meaning, example) sits inside the card instead of spilling over the lines around it, and the last controls that are still a little small (Talk's text box, Hold to talk and Send, and Sign in) are comfortable to hit with a finger. This finishes "the app works and looks good on iPhone and iPad".

## Done-check (must be able to pass or fail)
Use `tools/verify/lib/devices.mjs` with touch on. Signed in with studied kana and vocabulary, including a card with an example sentence (今年, "this year", has one), in the light and the dark theme. Measure only after the card's flip has finished.
1. At 844x390 and 667x375 (phone on its side), on `/study` (front and back) and `/practice` in Cards (front and back), every piece of the card's content lies fully inside the card's border: the word, the reading and its speaker button, the romaji, the meaning and the example sentence. Smaller type on short screens is fine. If a long example still does not fit, the inside of the card scrolls while the page and the action bar stay where they are.
2. At those two sizes the card is at least 120 px tall on `/study` and on `/practice`, the action bar stays fully on screen and never under the card (LJA-24's rule), and the lines under the card ("Voice: …" and "Practice doesn't affect your review schedule.") are not covered: the point at the centre of each line hits that line. Those two lines may be hidden on screens under 500 px tall.
3. Checks 1 and 2 also pass at 320x568, 375x667, 390x844, 820x1180 and 1180x820, where nothing spills today. The upright phone and iPad layouts stay as they are.
4. On `/talk` at 320x568, 375x667, 390x844, 844x390 and 820x1180, the text box, Hold to talk (also while it shows "Recording …") and Send each have a touch area of at least 44 by 44 px, and no two overlap: at the centre of each, and 20 px in from each of its four edges, the point hits that control. At 375 px and wider the text box shows its whole placeholder (a shorter placeholder is fine). LJA-25's rules still hold: Send is never pushed off the screen, the text is at least 16 px, and the mic survives a 30 px finger move.
5. On `/login` at 320x568, 390x844 and 820x1180, the Sign in button and the "Keep me signed in on this device" row (the whole row is its touch area) are at least 44 px tall, and the point at the centre of each hits it.
6. At 1180x820 with touch off (a mouse), the pages look as they do today apart from these sizes.
7. `node tools/verify/drive.mjs all` passes, including `responsive-shell`, `responsive-cards`, `responsive-talk`, `responsive-touch`, `study`, `practice` and `talk`.

## Proof wanted
- `npm run gates` output, green.
- Checks 1 to 3 added to `tools/verify/flows/responsive-cards.mjs`, check 4 to `responsive-talk.mjs` and check 5 to `responsive-touch.mjs`, all passing in `node tools/verify/drive.mjs all`. A failing check names the element, its box and the card's box.
- Screenshots, taken after the flip has finished, of the Study back with the example sentence and of the Practice Cards front and back at 844x390 and 667x375; of the Talk composer while recording at 375x667; and of Sign in at 390x844.

## Known
- Measured on 2026-12-22 on main with LJA-26 merged (live since 12:42 UTC), with touch emulation, after the flip had finished:
  - 844x390: the Study card is 108 px tall on the front and 90 px on the back. On the back the reading ことし starts 9 px above the card's top edge, and the example sentence ends 20 px below its bottom edge, drawn over "Voice: VOICEVOX — 九州そら". The Practice Cards card is only 44 px tall: the word on the front fills it, and on the back the meaning ends 14 px below it, over "Practice doesn't affect your review schedule.".
  - 667x375: the Study back card is 75 px tall, the reading starts 16 px above it and the example ends 27 px below it. The Practice back card is 44 px tall, the reading starts 32 px above it, the meaning ends 15 px below it and the example 43 px below it.
  - The action bar itself is fine at both sizes: fully on screen and never under the card.
  - On upright phones (320 to 430 px wide) and on iPads both ways nothing spills.
- On `/talk` the text box is 42 px tall, Hold to talk 38 px and Send 36 px at every size. The text box is 148 px wide at 390 px and 133 px at 375 px, so its placeholder shows as "Type in Japanes".
- On `/login` the Sign in button is 42 px tall and the "Keep me signed in" checkbox is 13 by 13 px.
- The screenshot `responsive-cards` takes straight after Show answer catches the card halfway through its flip, so it looks tilted and smaller. Wait for the flip to finish before measuring or taking a screenshot.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Do not touch `deploy/`, the Dockerfile's runtime layout, or anything under `data/`.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
