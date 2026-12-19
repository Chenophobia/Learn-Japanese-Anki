# Romaji under kanji and vocabulary readings

Depends on: LJA-6, LJA-8

## Goal
The turned card shows how a reading is spelled in Latin letters, for kanji and vocabulary as it already does for kana.

## Done-check (must be able to pass or fail)
On the running app, signed in, on `/study` and on `/practice`:
1. A turned vocabulary card shows the romaji directly under the reading in kana, smaller and muted: たべる with "taberu".
2. A turned kanji card shows the romaji for each reading, in the same order and with the same separator: "にち / ひ" with "nichi / hi".
3. Kana and grammar cards are unchanged.
4. The romaji is Hepburn, written the way a learner types it:
   - し shi, ち chi, つ tsu, ふ fu, じ ji, を o, ん n;
   - small ゃ ゅ ょ combine: きょう kyou, しゃ sha, ちゅ chu, じょ jo;
   - small っ doubles the next consonant: きって kitte, まっちゃ matcha;
   - long vowels are written as spelled in kana, with no macrons: とうきょう toukyou, おおきい ookii, ー repeats the vowel before it (コーヒー koohii);
   - ん before a vowel or y is written n': きんえん kin'en;
   - katakana reads the same as hiragana.
5. Anything that is not kana (a 〜, a /, a space, a kanji that slipped into a reading) is passed through as it is, and nothing is ever dropped or shown as "undefined".
6. The romaji is text a screen reader can skip: it is marked as Latin-script (`lang="ja-Latn"`).
7. The recording, the speaker button and everything else from LJA-6 and LJA-8 behave as before.

## Proof wanted
- `npm run gates` output, green.
- Unit tests for the kana-to-romaji function covering every rule in step 4 and step 5, and a test that runs it over every kanji and vocabulary reading in the seed data and fails if any result still contains kana or is empty.
- The existing flows still pass in `node tools/verify/drive.mjs all`, with one added check and screenshot of a turned vocabulary card and a turned kanji card showing romaji.

## Known
- The person asked for the spelling to be shown on the main study cards as well as in Practice: "how things are spelled".
- Readings in the seed look like "にち / ひ" for kanji and "おきる" for vocabulary. Some vocabulary readings contain 〜 or /.
- Work the romaji out in the browser from the reading. Nothing is stored.
- Add this to `docs/react-rebuild/feature-inventory.md`.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
