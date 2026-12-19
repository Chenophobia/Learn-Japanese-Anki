# Tap a card to see and hear how it is read

Ideas round: done

## Goal
While studying, tapping the flashcard turns it over, shows how it is read and what it means, and plays a recorded Japanese voice.

## Done-check (must be able to pass or fail)
On the running app, signed in, on `/study` with a card showing:
1. Clicking or tapping the card itself turns it over, exactly as "Show answer" and Space already do. Those two keep working.
2. The turned card shows the reading and the definition for every kind of card: kana shows the romaji; kanji shows the readings and the meaning; vocabulary shows the reading in kana and the meaning; grammar shows the meaning and the example sentence.
3. The moment the card is turned (by click, button or Space), the recording for that card plays once. What a card's recording is of:
   - kana: the character;
   - kanji: the example word (for 日 with example "日本 (にほん — Japan)", the word 日本), never a bare reading;
   - vocabulary: the word;
   - grammar: the Japanese part of the example sentence, without the English in brackets.
4. A speaker button sits beside the reading text on the turned card, at least 44 px square, with the accessible name "Play sound". Clicking it, or pressing R, plays the recording again from the start. Tapping elsewhere on the turned card does nothing. Nothing here rates the card or turns it back.
5. A speaker/muted icon button near the due and new counts turns automatic playing on and off, says which state it is in to screen readers, and the choice survives a reload. The "Play sound" button and R still work when it is off.
6. Sound never overlaps: tapping fast restarts the same recording; moving to the next card, leaving the page, or the tab going to the background stops it; the card sliding out never plays again.
7. The recording is fetched when the card's front appears, not when it is turned, so it starts without a wait.
8. A card with no recording, or one that fails to load, breaks nothing: the card turns, the text shows, the "Play sound" button is hidden, R does nothing, and the browser's own speech is never used as a stand-in.
9. Recordings are files under `/audio/`. The app finds a card's recording through one list file that maps the text in step 3 to a file name. The server sends them with an audio content type and a one-year immutable cache header, answers a `Range: bytes=0-1` request with 206 and a `Content-Range` header, and answers 404 for a missing one.
10. The app shows the credit line "Voice: VOICEVOX" followed by the voice name read from the list file, small and out of the way. With an empty list there is no credit line.
11. Rating, the queue counts, the slide animation and reduced-motion behaviour are unchanged.

## Proof wanted
- `npm run gates` output, green.
- Unit tests for the pure function that turns a card into the text of its recording, covering all four kinds, a kanji example word with brackets, and a grammar example with English in brackets.
- Tests that the server serves a recording with the headers in step 9, the 206 answer, and the 404.
- A new flow `tools/verify/flows/card-audio.mjs`, passing in `node tools/verify/drive.mjs all`, using a few tiny recordings and a list file made for the test and kept out of the real audio folder. It checks steps 1, 3 to 8 by watching which audio the page loads and plays. Screenshots of a turned card of each kind it reaches, sound on and sound off.
- The report says plainly that nobody heard a real voice, that the real recordings do not exist yet, and that playing on an iPhone was not checked.

## Known
- An earlier run of this ticket built the feature and it is already merged into the branch you start from, together with its design note and report under `docs/work/LJA-6/`. It was stopped only because its browser flow used a test recording that was not real audio; that is fixed (the flow now uses a real silent recording and waits for the card to finish turning). Do not rebuild. Read what is there, check every done-check line against it, fix what falls short, and bring the two notes up to date.
- Known gap to close: the flow's replay checks (the "Play sound" button and the R key) must prove the recording started again, by counting play events or seeing the position return to the start, not merely that audio is not paused.
- The verify driver starts Chrome muted. Keep it so: no test may send sound to the machine's speakers.
- The person rejected the browser's built-in speech as sounding poor. Recorded audio from VOICEVOX is the decision. The recordings themselves are made by a later ticket (LJA-7) and a person; this ticket ships with an empty list file and no real recordings.
- The list file's shape is this ticket's to define and LJA-7's to fill: it needs the voice name for the credit and a map from text to file name. File names will be a hash, with the `.m4a` extension (AAC).
- Phone browsers only play sound started inside a tap or key press, and are unreliable with more than one audio element. One audio element for the whole page, started inside the gesture, is what works.
- The study page keeps the leaving and the arriving card on screen together for a moment during the slide.
- The Practice page (LJA-8) will reuse the turning, the keys and the sound exactly as built here, and the gates reject copy-pasted blocks. Build them so a second page can use them.
- Add this feature to `docs/react-rebuild/feature-inventory.md`.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Do not touch `deploy/` or the Dockerfile's runtime layout.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
