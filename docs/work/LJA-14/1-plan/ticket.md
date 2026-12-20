# Practice: choose topics and mix them

## Goal
On the Practice tab the user picks one or more course topics they have already studied, from any part of the course, and practises them mixed together in one endless round.

## Done-check (must be able to pass or fail)
On the running app, signed in:
1. Practice shows a topic picker in place of today's single-choice kind filter. A topic is a unit of the course map (for example Hiragana › Base 46, Basic Kanji › Numbers, time & money, Everyday Life › Food & restaurants), shown under its chapter, in course order, with how many of its cards the user has learned.
2. Only topics with at least one learned card are listed, and a chapter with none is not shown. A topic the user has not started never appears, and practice never shows a card the user has not learned.
3. Any combination can be chosen: several topics in one chapter, topics from different chapters, and topics of different kinds (for example kana with grammar). Each chapter has one control that selects or clears all of its listed topics, and shows when only some of them are chosen. There are "All" and "None" shortcuts. Kana, Kanji, Vocab and Grammar shortcuts select every learned topic of that kind.
4. The cards practised are exactly the learned cards of the chosen topics, mixed in one round. Every card in the selection comes once, in random order, before any comes again, as today. The count line shows how many cards and topics are in the selection, for example "38 cards from 3 topics".
5. Changing the selection starts a fresh round from the new set straight away, without reloading the page. With nothing chosen, no card is shown; the page says to choose at least one topic, and Next and Show answer are not offered.
6. The choice is kept in the address and survives a reload. Opening Practice from the header brings back the last choice made in that browser. An old address with `?kind=kanji` still works and selects all learned kanji topics. Topics in the address that do not exist or have no learned cards are ignored, and if none are left the selection is All.
7. On a 320 px wide screen the picker fits without sideways scrolling, stays out of the way of the card (closed by default with a one-line summary of the choice, opened with a button), and every control can be reached and used with the keyboard and has an accessible name.
8. Everything Practice did before still holds: turning the card, Next, Again soon, the sound and its keys, the quiet line that practice does not change the schedule, the empty state for a user with no learned cards, and signed-out behaviour.
9. Practising and changing topics changes nothing on the server: the contents of the `user_cards` and `review_logs` tables are identical before and after, and the page makes no request that writes. The data response is `Cache-Control: no-store` and answers 401 signed out.

## Proof wanted
- `npm run gates` output, green.
- Tests on a seeded test database for the practice data: topics come with their chapter, order and learned count; topics and cards the user has not learned are absent; another user's cards never appear; the two tables are unchanged by reading.
- Unit tests for turning a choice into a card set and back into an address, including the old `?kind=` form, unknown topics and an empty choice.
- The practice flow in `tools/verify/flows/` extended, passing in `node tools/verify/drive.mjs all`: a user who has learned cards in two chapters picks one topic from each, sees only cards from those two, reloads and keeps the choice, clears all and sees the "choose a topic" state. Screenshots of the picker open and closed at desktop width and at 320 px.

## Known
- The person asked: "can we choose which topics we can review, and then can we make it so that we can mix and match different topics that I already gone through to review?" They mean the Practice tab, the endless review outside the schedule.
- "Learned" means the user has a schedule row for the card, as in the Practice ticket before this one.
- The course is 11 chapters and 50 units. The real user has so far learned cards in Hiragana (all five units) and Katakana (Base 46).
- The whole learned set is small (at most 667 cards). Loading it once with each card's topic and filtering in the browser is fine, and keeps "no writes" true by construction.
- The last choice may be kept in the browser. Nothing about it is stored on the server.
- Later tickets add a weak-spots option, a listening mode and a sentence builder that all draw from the same topic choice. Keep the choice in one place they can reuse.
- The look follows the rest of Practice and Study: same tokens in `app.css`, same spacing.
- Add this to `docs/archive/react-rebuild-feature-inventory.md` only if that page is still kept up to date; otherwise say in the build report what a reader needs to know.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Never write to, reset or change any user's progress.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
