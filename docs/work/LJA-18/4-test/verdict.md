All checks are in. The change is clean: no escape hatches, no comments, genuine subtraction (two parenthetical parsers collapsed into `splitExample`, `useCardAudio` generalized, `NextButton`/`handleAdvanceKey` extracted). The orchestrator's live drive passed all 13 flows including `practice-sentences`, and gates are green (1067 tests). No processes I started remain (the gates run completed).

One lean note: the change created `handleAdvanceKey` and migrated `ListeningRound` and `SentenceRound` to it, but the pre-existing `Practice.tsx#onAfterReveal` (Cards mode) still carries the logically-identical inline Space/Enter handler — a third caller it could have folded in. It's a pre-existing near-duplicate the change left unmerged, not one it added.

---

## What I ran
- `sh scripts/gates.sh` → `gates: ok`, exit 0 (typecheck, biome, no-comments, JSON-unknown grep, knip, jscpd, 1067/1067 tests pass).
- Read the ticket, design note, build report, doc note; read `sentences.ts`, `example-text.ts`, `SentenceRound.tsx`, `Practice.tsx`, both test files, the refactor diff, and `practice-sentences.mjs`.
- Read the orchestrator's browser drive at `.verify-evidence/orchestrator-drive.txt` (sandbox blocks headless Chrome here): `drive: 13 flow(s) passed`, exit 0.
- Grepped the changed TS/TSX for `any`, `as`, non-null `!`, `@ts-*`, and comments → none added.

## What I found
- **Splitting (done-check 3):** all six required splits are unit-tested and green; a seed sweep enforces no empty tile, no cut kanji/katakana run, and tiles rejoining the body. Closing `。！？` is stripped before tiling and reappears only in the revealed whole sentence. Sound.
- **Mixed-in tiles (5):** cap is `min(2, others.length)`, sampled from other sentences' tiles with answer-text tiles filtered out. Fewer-others → fewer mixed. Unit-tested.
- **Checking (7):** compares joined placed text to joined correct tiles, so repeated tiles are interchangeable — unit-tested with the `歯/を/を/磨きます` case.
- **No writes (10):** the orchestrator confirmed `user_cards`/`review_logs` unchanged; Sentences is built client-side from the read-only practice payload, no fetch on the path.
- **Refactor is a real subtract:** `japaneseOnly` and `parenthetical` deleted, both callers now use `splitExample`; `useCardAudio` takes text directly; duplicated Next button and advance-key handler lifted out (jscpd forced the latter two).
- Romaji passes kanji through unchanged for mixed sentences — acknowledged in the build report and rationale; every in-play sentence today is all-hiragana. Honest and acceptable.

## What I could not check
- Headless Chrome is sandboxed here, so I did not drive the UI myself; I relied on the orchestrator's saved drive, which passed.
- The no-sentences empty state (done-check 9) was not exercised live — the verify flow seeds 3+ sentences. I confirmed `NoSentences` renders on `sentenceItems.length === 0` with the picker above it, but did not see it on the running app.

CHECK done-check-1: PASS - orchestrator drive saw the Sentences mode set `mode=sentences` and survive a reload.
CHECK done-check-2: PASS - `sentencePool` runs over `cardsInPlay` (weak-spots-narrowed) and the count line "N sentences in play" was asserted live.
CHECK done-check-3: PASS - all six splits are unit-tested green plus a seed-wide invariant sweep.
CHECK done-check-4: PASS - `sentencePool` drops items whose split yields fewer than two tiles, unit-tested.
CHECK done-check-5: PASS - `buildSentenceTilePool` caps mix at other-sentence count and excludes answer-text tiles, unit-tested.
CHECK done-check-6: PASS - tiles are native buttons (keyboard-usable) and Check appears only once a tile is placed; seen live placing tiles.
CHECK done-check-7: PASS - orchestrator saw the wrong build show the right order and both builds show the full sentence, romaji, card and Next.
CHECK done-check-8: PASS - score shown live advancing 1-of-1 then 1-of-2; wrong answers re-queue via the existing 4-6 `deferPracticeCard` path.
CHECK done-check-9: N/A - the no-sentences empty state was not driven live; the code renders `NoSentences` with the picker above on the zero branch.
CHECK done-check-10: PASS - orchestrator confirmed `user_cards`/`review_logs` identical before and after.
CHECK done-check-11: PASS - listening, weak-spots, study and romaji flows all passed in the same drive.
CHECK typing: PASS - no `any`, non-null `!`, unsound assertion or `@ts-*` added; boundaries use exhaustive `never` checks.
CHECK comments: PASS - no comment added to any TS/TSX/test file.
CHECK subtract: PASS - two parenthetical parsers collapsed into `splitExample`, `useCardAudio` generalized, Next button and advance-key handler extracted and shared.
CHECK lean: PASS - no added near-duplicate; one pre-existing clone (`Practice.tsx#onAfterReveal`) could still adopt the new `handleAdvanceKey`.
CHECK notes: PASS - the design note and build report match the code, including the candid romaji-kanji caveat.
CHECK docs: PASS - the CHANGELOG and rationale describe the real behavior; architecture.md/README.md unchanged per Listening precedent, leaving nothing a reader needs missing.

VERDICT: PASS+NOTES
