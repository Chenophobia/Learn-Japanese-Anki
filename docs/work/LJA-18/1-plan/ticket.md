# Practice: sentence builder

Depends on: LJA-17

## Goal
In Practice the user can switch to Sentences: they see the English of a sentence from the topics they chose and rebuild the Japanese from word tiles, with a few tiles mixed in from their other chosen topics.

## Done-check (must be able to pass or fail)
On the running app, signed in, on `/practice`:
1. The Practice mode switch gains a third mode, Sentences (`mode=sentences` in the address, survives a reload).
2. The sentences are the example sentences of the learned vocabulary and grammar cards in the chosen topics (narrowed to weak spots when that switch is on). The count line says how many sentences are in play.
3. A sentence is split into tiles that keep each word whole, with its particle attached. These splits must hold:
   - 毎朝七時に起きます。 → 毎朝七時に / 起きます
   - 朝ご飯を食べます。 → 朝ご飯を / 食べます
   - 食べてから歯を磨きます。 → 食べてから / 歯を / 磨きます
   - 仕事が終わった後で映画を見ます。 → 仕事が / 終わった後で / 映画を / 見ます
   - ごはんをたべる。 → ごはんを / たべる
   - にほんごをはなす。 → にほんごを / はなす
   A tile never splits a run of kanji or katakana, or a word from its okurigana (never 食 / べ). The closing 。！？ is not a tile; it is added at the end.
4. A sentence that splits into fewer than two tiles is left out.
5. The prompt is the English of the sentence. Under it are the sentence's tiles plus two tiles taken from other sentences in play, all shuffled. A mixed-in tile is never the same text as a tile of the answer. When fewer than two other sentences are in play, fewer tiles are mixed in.
6. Tapping a tile moves it to the answer line in order; tapping a tile in the answer line puts it back. Tiles can be used with the keyboard. "Check" is offered once at least one tile is placed.
7. Check marks the answer right when the placed tiles, joined, give the sentence (repeated tiles are interchangeable). When wrong, the right order is shown under the user's answer. Either way the sentence is shown whole with its reading in romaji, the card it came from (word and meaning, or pattern and meaning), and a Next button (also Space or Enter). If the sentence has a recording, a play button plays it.
8. A running score for the visit is shown, as in Listening. Sentences come in the endless shuffled order of Practice, and one answered wrong comes back four to six sentences later.
9. If no sentence is in play, the page says why in one line (for example that the chosen topics have no example sentences, or only very short ones) and offers to pick other topics.
10. Sentences changes nothing: `user_cards` and `review_logs` are identical before and after, and no request writes.
11. Cards, Listening, the topic picker and Weak spots behave as before.

## Proof wanted
- `npm run gates` output, green.
- Unit tests for splitting, covering every example in step 3 and a test that splits every vocabulary and grammar example sentence in the seed and fails if any tile cuts a kanji or katakana run, if any tile is empty, or if the tiles do not join back to the sentence.
- Unit tests for choosing mixed-in tiles and for checking an answer with repeated tiles.
- A flow in `tools/verify/flows/`, passing in `node tools/verify/drive.mjs all`: a user with learned vocabulary in two topics switches to Sentences, builds one sentence right and one wrong, sees the score and the full sentence, and the two tables are unchanged. Screenshots of a sentence being built, a right answer and a wrong answer, at desktop width and at 320 px.

## Known
- The person was offered "a sentence builder that mixes words from topics you've already finished" and asked for it to be built.
- Example sentences are stored as Japanese followed by the English in brackets: "毎朝七時に起きます。(I wake up at 7 every morning.)". Hiragana-chapter words have all-hiragana sentences such as "ごはんをたべる。(I eat rice.)".
- The browser's built-in Japanese word splitter is not good enough: it gives 食 / べ / ます. Particles that end a tile are を always; は が に で と も へ や の から まで より when a kanji or katakana follows; and 、. All-hiragana sentences can only be split safely at を.
- The real user has so far learned only kana and the twelve all-hiragana First verbs, so their sentences are short; the mixed-in tiles are what makes those worth doing.
- The romaji function from the romaji ticket already exists; reuse it.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Never write to, reset or change any user's progress.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
