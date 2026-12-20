# LJA-18 design: Practice sentence builder

## What I found

`PracticeData` already ships full `CardFaces` per card (`practice.ts` unchanged
needed), so Sentences can be built entirely client-side from `data.cards`, the
same `cardIds` pool Cards/Weak spots already compute. `listening.ts` is the
template: a pure pool function + a pure choice-builder + a round component
wired into `Practice.tsx` exactly like `ListeningBody`. `practice-deck.ts`
(`startPracticeDeck`/`nextPracticeCard`/`deferPracticeCard`, the 4-6 defer
window) is pool-agnostic and reusable as-is for the sentence pool.
Example-sentence text lives as `"日本語 (English)."` in `vocab.back.example_sentence`
and `grammar.back.example`; both `card-audio.ts#japaneseOnly` and
`listening.ts#parenthetical` already parse this shape, one way each.

## Shapes considered

Tiling: a real segmenter vs. the ticket's literal particle/comma scan (を and
、 always end a tile; は が に で と も へ や の から まで より only when kanji
or katakana follows). Verified the scan against all 6 given examples by hand;
chose it as specified — it can't be checked, but the test sweep over every
seed sentence enforces the three safety invariants (no empty tile, no cut
kanji/katakana run, tiles rejoin the sentence).

Mixed-in tiles: picked by counting *other sentences in play* for the cap
(`min(2, others.length)`), then sampling from the pooled tiles of those
sentences, excluding any text equal to an answer tile — mirrors
`buildListeningChoices`'s wrong-answer sampling.

Tile identity: each round assigns tiles a numeric id so duplicate texts stay
distinguishable in the UI; checking compares the *joined text* of placed ids
against the joined correct tiles, so repeated tiles are naturally
interchangeable with no extra logic.

## Chosen approach

New `src/shared/sentences.ts`: `splitSentenceTiles`, `sentencePool`,
`buildSentenceTilePool`, `sentenceAnswerCorrect`. New
`src/client/components/SentenceRound.tsx` mirrors `ListeningRound.tsx`. Wire
a third `"sentences"` mode into `Practice.tsx` (`mode=sentences` in the URL),
reusing the existing `cardIds` pool and the deck helpers.

## Removed or simplified

- Extracted `src/shared/example-text.ts#splitExample` and deleted the two
  near-duplicate parenthetical parsers (`japaneseOnly`, `parenthetical`);
  `card-audio.ts` and `listening.ts` now call the one function, and
  `sentences.ts` reuses it instead of a third copy.
- Generalized `useCardAudio` to take the lookup text directly instead of a
  `CardFaces` item, deleting the `recordingText(item)` call from inside the
  hook. `ListeningRound` and `useCardAudioPanel` now pass the text they
  already have; `SentenceRound` reuses the same hook for the sentence's own
  text instead of a new one-off audio hook.

## Files expected to touch

`src/shared/{sentences,example-text,card-audio,listening}.ts`,
`src/client/audio/{useCardAudio,useCardAudioPanel}.ts(x)`,
`src/client/components/{SentenceRound,ListeningRound}.tsx`,
`src/client/pages/Practice.tsx`, matching tests, one new verify flow.

## Risks

The literal particle scan can split mid-word for homographs with a particle
spelled the same as part of a word (e.g. のmid-word before kanji); accepted
per ticket's own heuristic and bounded by the invariant sweep. Romaji for a
mixed kanji/kana sentence leaves kanji untouched (`toRomaji` is word-reading
oriented) — acceptable since real sentences in play today are all-hiragana.
