# Practice: weak spots

Depends on: LJA-14

## Goal
In Practice the user can narrow the chosen topics to the cards they miss most, and go over just those without end.

## Done-check (must be able to pass or fail)
On the running app, signed in, on `/practice`:
1. Next to the topic picker there is a "Weak spots" switch, off by default. Its state is kept in the address (`weak=1`) and survives a reload.
2. A miss is a review rated Again. A card's weak score is its number of misses; ties go to the card missed most recently.
3. With Weak spots on, the round holds only cards from the chosen topics that have at least one miss, at most the 20 with the highest weak score. The count line says so, for example "12 weak spots from 3 topics".
4. The cards still come in the endless shuffled order of Practice (each once before any again), and Again soon still works.
5. A turned card in Weak spots shows a quiet line with how often it was missed, for example "Missed 3 times", and when it was last missed, as a date.
6. If none of the chosen cards has ever been missed, the page says so in a friendly line and offers to turn Weak spots off; no card is shown.
7. Turning Weak spots off brings back the full selection at once. Changing topics while it is on recalculates the weak spots for the new topics.
8. Practising with Weak spots changes nothing: `user_cards` and `review_logs` are identical before and after, and no request writes.
9. Everything from LJA-14 and earlier Practice tickets still holds.

## Proof wanted
- `npm run gates` output, green.
- Tests on a seeded test database: misses are counted per card from the review history; only the user's own reviews count; a card rated Hard, Good or Easy only is not a weak spot; the cap of 20 and the tie rule hold; reading changes neither table.
- A flow in `tools/verify/flows/`, passing in `node tools/verify/drive.mjs all`: a user rates some cards Again in Study, turns on Weak spots in Practice and sees exactly those cards, with the miss line; a user with no misses sees step 6. Screenshots of a turned weak card and of the empty case.

## Known
- The person was offered "a weak-spots mode that pulls the cards you miss most" and asked for it to be built.
- The real user's history has 369 reviews, 50 of them rated Again, so the mode will have cards to show for them.
- The review history already holds every rating with its time; nothing new needs storing.
- Listening mode (a later ticket) will draw from the same pool, so keep "the cards in play" as one thing that both the topic choice and this switch shape.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Never write to, reset or change any user's progress.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
