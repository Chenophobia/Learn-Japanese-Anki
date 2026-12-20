# LJA-18 build report: Practice sentence builder

## What changed

Added a third Practice mode, Sentences (`mode=sentences` in the URL, persisted
like Listening's `mode=listen`). New `src/shared/sentences.ts`:
`splitSentenceTiles` (the を/、-always, kanji/katakana-gated particle scan),
`sentencePool` (filters learned vocab/grammar cards to those with ≥2 tiles),
`buildSentenceTilePool` (answer tiles + up to 2 mixed-in tiles from other
sentences in play, never matching an answer tile's text) and
`sentenceAnswerCorrect` (joined-text comparison, so repeated tiles are
interchangeable). New `SentenceRound.tsx` renders the English prompt, a tap
area for the answer line and the tile pool, a Check/Next bottom bar, and on
reveal the full sentence, its romaji (via the existing `toRomaji`), the
originating card's word/meaning or pattern/meaning, and a play button when a
recording exists. `Practice.tsx` wires the mode in using the same `cardIds`
pool and deck helpers Cards/Weak spots already use — no server change was
needed since `PracticeData` already ships full card faces.

## Removed or simplified

- `card-audio.ts#japaneseOnly` and `listening.ts#parenthetical` were two
  near-duplicate parenthetical parsers; replaced both with one
  `src/shared/example-text.ts#splitExample`, reused by `sentences.ts` too.
- `useCardAudio` took a `CardFaces` item and called `recordingText` inside
  itself; generalized it to take the lookup text directly so `SentenceRound`
  can reuse it for the sentence's own text instead of a new audio hook.
  `ListeningRound` and `useCardAudioPanel` now pass the text they already
  have.
- `ListeningRound`'s and the new `SentenceRound`'s identical "Next (space)"
  button and identical advance-on-Space/Enter keydown handler were lifted out
  to `NextButton.tsx` and `keyboard.ts#handleAdvanceKey` (jscpd caught both
  clones; this is why).

## How I proved it

- Hand-verified `splitSentenceTiles` against all 6 examples in the ticket.
- `test/shared/sentences.test.ts`: those 6 cases, plus a sweep of every
  vocabulary and grammar example sentence in the real seed asserting no empty
  tile, no tile cutting a kanji/katakana run, and tiles rejoining the
  sentence; `sentencePool`, `buildSentenceTilePool` (mix count tracks the
  number of other sentences in play, never mixes in an answer-text tile), and
  `sentenceAnswerCorrect` (repeated tiles interchangeable).
- `test/shared/example-text.test.ts` for the extracted splitter; existing
  `card-audio.test.ts`/`listening.test.ts` still pass unchanged, confirming
  the refactor didn't change behavior.
- `npm run gates` is green: typecheck, lint/format, no-comments, the
  JSON-unknown grep, knip, jscpd, and all 1067 tests (`npm test`).
- `npm run build` succeeds.
- Separately ran the seed/migration path against a fresh temp `DATA_DIR`
  (importing `db/index.ts` triggers `seedIfEmpty`) and called `sentencePool`
  on real seeded vocab/grammar cards: 10 qualifying sentences came back with
  correct tiles and English, confirming the verify flow's seeding helper
  works against the real schema before the orchestrator drives it in Chrome.
- Added `tools/verify/flows/practice-sentences.mjs` (desktop + 320px,
  builds one sentence right and one wrong, checks the count line, the score
  line, the revealed sentence/romaji/card info, and that `user_cards`/
  `review_logs` are unchanged). Gave the answer-line and tile-pool containers
  an `aria-label` so the flow (and a screen reader) can tell them apart.

## Gate failures and how I resolved them

- `jscpd` first flagged the duplicated "Next" button JSX between
  `ListeningRound` and `SentenceRound` (extracted `NextButton.tsx`), then
  flagged the duplicated advance-keydown handler (extracted
  `handleAdvanceKey` into `keyboard.ts`). Both are described above.
- `biome ci` wanted import sorting/formatting on the two new files; fixed
  with `biome check --write .`.
- `biome`'s a11y rule rejected `aria-label`/`role="group"` on a plain `<div>`
  tile container; switched those two containers to `<fieldset>`, which it
  accepts directly.

## Not verified

The sandbox blocks headless Chrome, so I did not run
`node tools/verify/drive.mjs` myself; the orchestrator runs it and saves
output to `.verify-evidence/orchestrator-drive.txt`. I also did not get
permission to start a live HTTP server in this session, so the Sentences
page was never exercised in an actual browser — only through unit tests, the
direct DB/seed check above, and `npm run build`.
