# Talk tab: the partner speaks its replies

Depends on: LJA-19

## Goal
The user hears each of the partner's replies in the VOICEVOX voice of the card recordings, starting while the rest of the reply is still being written.

## Done-check (must be able to pass or fail)
On the running app, signed in, with Claude and the VOICEVOX engine replaced by stand-in servers:
1. As a reply arrives on `/talk`, each sentence is sent for speech as soon as it is complete (it ends in 。, ！, ？, !, ? or a line break, or the reply ends). Sentences play in order, one after another, never over each other.
2. The first sentence starts playing before the last sentence of a three-sentence reply has finished arriving.
3. The sentence being spoken is marked in the text.
4. A sound on/off button on `/talk` uses the same remembered choice as the speaker toggle of Study and Practice Cards (LJA-6). With sound off no speech request is made.
5. Stop, New talk, leaving the page, or sending a new line ends playback at once and drops anything waiting to be spoken.
6. A speaker button beside any partner line speaks that line again.
7. The server's speech endpoint takes one sentence of at most 200 characters, asks the engine at `VOICEVOX_URL` for it in the voice `VOICEVOX_SPEAKER` (the setting the recording script reads), at speed 0.9 and pre-phoneme length 0.3 like the card recordings, and returns the audio. Longer text gets 400. Signed out gets 401. It follows the same origin rule as the app's other writing requests.
8. While a voice is in use, `/talk` shows the credit "Voice: VOICEVOX — <name>" the way Study does, with the name read from the engine.
9. With `VOICEVOX_URL` unset the server does not fall back to any default address: `/talk` shows no sound controls and makes no speech request, and the typed talk works as in LJA-19.
10. If the engine is unreachable or answers with an error, the text keeps arriving, the page shows one quiet line saying the voice is unavailable, and it does not retry that sentence.
11. Nothing is written to the database or to disk. Study, Practice (Cards, Listening, Sentences) and their sound behave as before.

## Proof wanted
- `npm run gates` output, green.
- Unit tests for splitting a reply into sentences as pieces arrive: a sentence split across pieces, several sentences in one piece, a reply with no closing mark, and quotation such as 「そうですか。」 kept as one unit with what follows it.
- Tests for the speech endpoint against a stand-in engine started inside the test: steps 7, 9 and 10.
- An addition to `tools/verify/flows/talk.mjs`, passing in `node tools/verify/drive.mjs all`, with stand-in servers: sentences are requested in order while the reply is still arriving, sound off makes no request, Stop empties the queue. Evidence is the stand-in's request log with times, plus a screenshot of the marked sentence.
- The report says that no real engine was called and nothing was played out loud.

## Known
- The engine's API: `POST /audio_query?text=…&speaker=N` returns a JSON query with settings such as `speedScale` and `prePhonemeLength`; `POST /synthesis?speaker=N` with that JSON as the body returns a WAV file. Its `/speakers` lists voice names with their style ids. The same engine made the card recordings (LJA-7), in the voice 九州そら, style 16.
- On the Mac mini a short sentence takes the engine about 0.4 seconds (measured 2026-12-20). A sentence comes back as a few hundred kilobytes of WAV. Return it as it comes; the server has no audio encoder.
- On the live machine the engine runs outside the app's container, so its address is always read from `VOICEVOX_URL` and never assumed to be localhost.
- Browsers only allow sound after the user has acted on the page. Choosing a starter or sending a line counts.
- A stand-in engine can answer with a short silent PCM WAV built in the test. In LJA-17 a hand-made compressed audio fixture could not be replayed by Chrome and cost hours; when a browser check fails, log the audio element's error and events before changing the app.
- Never play sound out loud on the Mac mini while verifying: the verify browser runs muted; check that playback was asked for.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Do not touch `deploy/`, the Dockerfile's runtime layout, or anything under `data/`.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
