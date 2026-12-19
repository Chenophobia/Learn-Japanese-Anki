# Practice tab: go over learned cards again without end

Depends on: LJA-6

## Goal
A new Practice tab lets the user go over every card they have already learned, as many times as they like, without changing their study schedule.

## Done-check (must be able to pass or fail)
On the running app, signed in:
1. The header shows Map, Study, Practice and Stats. Practice opens `/practice`, with the page title "Practice", and is marked as the current page there. At a 320 px wide screen the header still fits on one line with nothing cut off.
2. `/practice` shows one card the user has already been introduced to in Study (it has been rated at least once). It never shows a card the user has not met, and never another user's.
3. The card behaves as it does on Study after LJA-6: click, "Show answer" or Space turns it; the reading and the definition show; the recording plays; the speaker button, R and the sound on/off button work and share the same on/off choice.
4. After the card is turned, two buttons replace "Show answer" in the same place at the bottom: "Next" (also Space or Enter) and a plainer "Again soon". There are no rating buttons and no colours borrowed from them.
5. "Next" brings another card. Every card in the selection is shown once, in random order, before any is shown a second time; then the order is shuffled again and it carries on without end. The same card never comes twice in a row unless it is the only one.
6. "Again soon" brings the next card too, and puts the current one back in four to six cards' time (or as late as possible when fewer are left). It is remembered only until the page is left.
7. With exactly one learned card, "Next" shows that card again, turned back to its front.
8. Filters All, Kana, Kanji, Vocab and Grammar limit practice to that kind. A kind with no learned cards is disabled. The choice is kept in the address (`/practice?kind=kanji`) and survives a reload. The page shows how many cards are in the selection.
9. A quiet line under the card says that practice does not change the schedule.
10. Practising changes nothing: the contents of the `user_cards` and `review_logs` tables are identical before and after any number of practice cards, and the page makes no request that writes.
11. Coming back to the tab from another window does not swap the card on screen or reshuffle.
12. A user who has learned no cards yet sees a short message saying so and a link to `/study`.
13. Signed out, `/practice` goes to the sign-in page like the other pages, and the data it loads answers 401. The data response is `Cache-Control: no-store`.

## Proof wanted
- `npm run gates` output, green.
- Tests on a seeded test database for the practice data: only introduced cards, another user's cards never appear, and the two tables are unchanged by reading it.
- Unit tests for the ordering in steps 5, 6 and 7.
- A new flow `tools/verify/flows/practice.mjs`, passing in `node tools/verify/drive.mjs all`: a fresh user sees step 12; after that user rates a few cards in Study, Practice shows only those cards, goes round more than once, "Again soon" brings a card back within six, and the two tables hold the same rows afterwards. Screenshots of the tab at desktop width and at 320 px, a turned card, the filters and the empty state.

## Known
- An earlier run of this ticket built the page and it is already merged into the branch you start from, with its design note and report under `docs/work/LJA-8/`. It ran out of time, not ideas. Do not rebuild. Read what is there, check every done-check line against it, fix what falls short, and bring the two notes up to date.
- Two faults were found in that run and fixed by hand before you start; confirm both hold. First, a card that came round again while its old slide was still leaving stayed invisible, because each new card cancelled the slide clean-up; the slides are now one current and one outgoing. Study never showed this because a card never recurs there. Second, four links did not fit the header at 320 px.
- "Learned" means the user has a schedule row for the card. Nothing else marks a card as met.
- Practice is deliberately outside the FSRS schedule. The user asked to "revisit and re-practise the things I was learning, infinitely".
- The whole learned set is small (at most 667 cards). Loading it once and doing the shuffling in the browser is fine, and makes "no writes" true by construction.
- Do not compare the "due" count before and after as proof of step 10: cards rated a minute ago come due on their own.
- The turning, the keys and the sound were built in LJA-6 to be shared. Reuse them; the gates reject copy-pasted blocks.
- The look follows Study: same card, same spacing, same tokens in `app.css`.
- Add the Practice page to `docs/react-rebuild/feature-inventory.md`.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
