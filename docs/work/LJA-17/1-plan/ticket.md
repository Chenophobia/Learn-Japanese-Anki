# Practice: listening mode

Depends on: LJA-15

## Goal
In Practice the user can switch to Listening: they hear a card's recording without seeing the Japanese, pick its meaning from four choices, and go on without end.

## Done-check (must be able to pass or fail)
On the running app, signed in, on `/practice`:
1. Practice has a mode switch with Cards (today's practice, the default) and Listening. The mode is kept in the address (`mode=listen`) and survives a reload. The switch is built so a later ticket can add a third mode.
2. Listening draws from the same pool as Cards: the chosen topics, narrowed to weak spots when that switch is on. Only cards that have a recording take part. The count line says how many cards can be heard.
3. Each turn plays the card's recording once on its own, and a large play button (and the R key) plays it again. The Japanese text, reading and romaji are hidden until the user answers. Listening plays sound even when the sound on/off switch of Cards is off, and the switch is not shown in Listening.
4. Four choices are shown, one right and three wrong, in random order. What is asked depends on the kind: kana, its romaji; vocabulary, its meaning; kanji, the meaning of the example word that is heard; grammar, the English of the example sentence that is heard. Wrong choices come from other learned cards of the same kind, are all different from each other and from the right one, and are never the same text as the right one.
5. Choices can be picked by click or with the keys 1 to 4. After picking, the right choice is marked, a wrong pick is marked as wrong, and the card is shown in full (the Japanese, its reading and romaji) with a Next button (also Space or Enter).
6. The page keeps a running score for the visit, for example "7 of 9 right". It is not stored anywhere.
7. Cards come in the endless shuffled order of Practice (each once before any again). A card answered wrong comes back four to six cards later, like Again soon.
8. If no card in the pool has a recording, or a kind has fewer than four different answers among the user's learned cards, those cards are left out; if nothing is left, the page says why in one line and offers to go back to Cards.
9. Listening changes nothing: `user_cards` and `review_logs` are identical before and after, and no request writes.
10. Cards mode, the topic picker and Weak spots behave as before.

## Proof wanted
- `npm run gates` output, green.
- Unit tests for building a question: the right answer per kind, three distinct wrong answers of the same kind, no duplicates of the right answer, the leave-out rules in step 8, and the wrong-answer return in step 7.
- A flow in `tools/verify/flows/`, passing in `node tools/verify/drive.mjs all`: a user with learned kana and vocabulary switches to Listening, sees no Japanese before answering, answers one right and one wrong with the number keys, sees the score and the card in full, and the two tables are unchanged. Screenshots of a question, a right answer and a wrong answer, at desktop width and at 320 px.

## Known
- The person was offered "a listening-only mode, where you hear the word and pick the meaning without seeing it, reusing the existing VOICEVOX card audio" and asked for it to be built.
- Every card's recording already exists, made with VOICEVOX, and is found through the audio manifest the way Study and Practice find it. What is recorded per kind: kana, the character; vocabulary, the word; kanji, its example word; grammar, its example sentence.
- Kanji example words and grammar examples carry their English in brackets after the Japanese, for example "日本 (にほん — Japan)" and "食べてから歯を磨きます。(After eating, I brush my teeth.)".
- Never play sound out loud on the Mac mini while verifying: drive the browser muted and check that playback was asked for.
- Reuse the sound, keys and card pieces from Study and Practice; the gates reject copy-pasted blocks.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- No new recordings and no change to the audio files.
- Do not change the `scripts` section of `package.json`.
- Never write to, reset or change any user's progress.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
