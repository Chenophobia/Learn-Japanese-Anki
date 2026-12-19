# Make the card recordings with VOICEVOX

Depends on: LJA-6

## Goal
One command makes a recorded Japanese voice for every card, so the sound built in LJA-6 has something to play.

## Done-check (must be able to pass or fail)
`npm run audio` is already in `package.json` and runs `scripts/audio.ts`, which this ticket writes. With a VOICEVOX engine at `VOICEVOX_URL` (default `http://127.0.0.1:50021`):
1. `npm run audio` reads every card in the seed data, works out each card's text with the same function the app uses (LJA-6), and for each distinct text makes one AAC `.m4a` file in the app's audio folder, named by a hash of the text, the voice and the voice settings. It then writes the list file in the shape LJA-6 defined, including the voice's name as the engine reports it.
2. The voice is chosen by `VOICEVOX_SPEAKER` (a style id). Its name is read from the engine's `/speakers`, never hard-coded.
3. Words are spoken a little slower than the engine's default (speed 0.9) and sentences slower still (0.85), with a short silence before the first sound so it is not clipped.
4. For vocabulary, the engine is given the written word (起きる), and the kana it says it will speak is compared with the card's reading (おきる), ignoring the difference between hiragana and katakana and how long vowels are written. On a mismatch the reading in kana is spoken instead.
5. An overrides file, kept beside the script and not in the seed data, maps a card's text to the exact text or kana the engine should be given. It ships with entries for the kana that cannot be said alone (ん, っ, ー and their katakana) and is otherwise empty.
6. Every run writes a review sheet (a text or CSV file, not committed): one line per recording with the card kind, the text, what the engine said it would speak, and whether a fallback or an override was used.
7. Run again with nothing changed, it makes no engine calls for files that exist and reports "0 made". Changing the voice or a setting makes new files. It never deletes a file.
8. `npm run audio -- --sample` makes about twelve texts (three of each kind, taken from the seed) in each voice listed in `VOICEVOX_SAMPLE_SPEAKERS` into a separate samples folder outside the app's audio folder, with file names that say the voice and the text, and does not touch the list file.
9. With no engine reachable, or `ffmpeg` missing, it stops with a one-line reason and changes nothing.

## Proof wanted
- `npm run gates` output, green.
- Tests that run the generator against a fake engine started inside the test, with the encoder replaced by a stand-in: steps 1, 2, 4 (a match and a mismatch), 5, 7, 8 and 9. A test for the kana comparison on its own, with long-vowel and katakana cases.
- The report says that no real engine was called and no real recording was made or listened to.

## Known
- The engine's API: `GET /speakers` lists voices and their style ids; `POST /audio_query?text=…&speaker=N` returns a JSON query that includes `kana` (what will be spoken) and settings such as `speedScale` and `prePhonemeLength`; `POST /synthesis?speaker=N` with that JSON as the body returns a WAV file.
- There are 667 cards and roughly 560 distinct texts. At about 48 kbit/s mono the whole set is a few megabytes, small enough to commit.
- Compress with `ffmpeg` only. It is installed where the recordings will be made.
- The real recordings are made after this ticket by a person's session on the Mac mini, who listens to the samples, picks the voice, runs the command and commits the files. Do not commit real recordings and do not try to reach a real engine while building.
- Grammar example sentences have no kana to check against (辛い can be からい or つらい). The review sheet and the overrides file are how a person catches and fixes those.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`; the `audio` entry is already there and the orchestrator blocks any ticket that edits it.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
