# LJA-17 design: Practice listening mode

## Found
- `/api/practice` already returns every learned card as full `CardFaces` (`practiceCards`, `src/server/practice.ts`); no new endpoint needed — mirrors the LJA-15 decision to extend one payload. The LJA-15 design doc names `selectedCardIds` as "the reusable 'cards in play' seam for weak spots **and listening mode**" — this ticket is the anticipated use.
- `cardsInPlay`/`selectedCardIds` (`src/shared/practice-topics.ts`) and the endless-shuffle/defer-four-to-six deck (`src/shared/practice-deck.ts`) are pure and id-based; Listening reuses both unchanged.
- Audio stack (`src/shared/card-audio.ts`, `src/client/audio/*`) resolves one recording per kind already; `japaneseOnly` only strips the bracket, it never captures the English inside — no existing parser for "日本 (にほん — Japan)" (em-dash splits reading/meaning) vs "…(After eating…)" (whole parenthetical is the sentence).
- `StudyCard.tsx`'s `FrontFace`/`BackFace` switches already render every kind's char/reading/romaji/meaning/example; they're private. Listening's "show the card in full" needs exactly this content, stacked rather than flipped.

## Shapes considered
1. A standalone Listening page/route. Rejected: would re-derive topic/weak-spot pool logic and drift from Cards.
2. One more boolean threaded through every branch of `Practice.tsx`. Rejected: reveal-and-rate is a different state machine from hear-then-pick-four; inlining doubles branching in an already 320-line file.
3. **Chosen:** `Practice.tsx` keeps owning fetch/topics/weak-spots/mode and computes the pool; a new pure `src/shared/listening.ts` builds the per-kind right answer, the eligible pool (has a recording, kind has ≥4 distinct answers among *all* learned cards, not just the selected topics — distractors may come from anywhere), and one question's 4 shuffled choices. A new `ListeningRound` component owns turn-local state (picked/answered/score) and keyboard (1-4, R, Space/Enter), calling back into Practice's existing `next`/`againSoon`.

## Files expected to touch
`src/shared/shuffle.ts` (new, generic swap extracted from `practice-deck.ts`), `src/shared/practice-deck.ts`, `src/shared/listening.ts` (new), `src/client/components/StudyCard.tsx` (export `FrontFace`/`BackFace`), `src/client/components/ModeSwitch.tsx` (new), `src/client/components/ListeningRound.tsx` (new), `src/client/pages/Practice.tsx`, `test/shared/listening.test.ts` (new), `tools/verify/flows/practice-listening.mjs` (new), `docs/explanation/rationale.md`.

## Risks
- "Among the user's learned cards" (step 8) is read as the whole learned set, not the topic-filtered pool, since distractors (step 4) explicitly come from "other learned cards of the same kind" with no topic restriction; flagging this reading in the report.
- Bracket parsing only has two real seed shapes to go on (em-dash for kanji, whole-parenthetical for grammar); a future seed entry in a third shape would need a third case.
- Mode lives in the URL only (`mode=listen`, like `weak=1`), not localStorage; satisfies "survives a reload" without a second persistence path.

## Removed or simplified
Extracting a generic `shuffle<T>` into `src/shared/shuffle.ts` removes what would otherwise be a second hand-written Fisher-Yates for string choices. Exporting `StudyCard`'s `FrontFace`/`BackFace` instead of writing four new per-kind "show in full" switches removes ~40 lines of duplicate per-kind rendering that the no-copy-paste gate would reject anyway.
