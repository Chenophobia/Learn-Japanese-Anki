# LJA-15 design: Practice weak spots

## Found
- Practice.tsx fetches `/api/practice` once, filters client-side with the pure `selectedCardIds(cards, topicIds)` (practice-topics.ts), feeds the resulting ids into the pure deck logic (practice-deck.ts). Topic choice is kept in `?topics=` and localStorage via `persistSelection`/`resolveTopicSelection`.
- `review_logs` already stores every rating with `reviewedAt`; `Rating.Again === 1`. An index on `(user_id, reviewed_at)` already exists.
- LJA-14's report built `selectedCardIds` explicitly as the reusable "cards in play" seam for weak spots and listening mode.

## Shapes considered
1. A new `/api/practice/weak-spots` endpoint fetched on toggle. Rejected: adds a round trip, breaks the fetch-once-filter-locally architecture LJA-14 set up, complicates the "no request writes" proof.
2. Compute everything client-side from the existing payload. Impossible: the client never sees `review_logs`.
3. **Chosen:** extend the one `/api/practice` payload. `practiceCards` gets a `LEFT JOIN` against `review_logs` (`rating = Again`), grouped per card, adding `missCount`/`lastMissedAt`. A new pure `cardsInPlay(cards, topicIds, weakSpotsOn)` in `practice-topics.ts` composes `selectedCardIds` with a filter/sort/cap(20) step when weak spots is on, and Practice.tsx calls it instead of `selectedCardIds` directly. `weak=1` lives in the URL next to `topics=`.

## Why
Keeps the existing single-fetch, pure-filter shape; weak spots is just another way the same derived "cards in play" list gets shaped, which is what LJA-14 intended. No new endpoint, no extra request, "no request writes" holds trivially since the whole feature is a different `SELECT`.

## Files expected to touch
- `src/server/practice.ts`, `src/shared/api.ts` (miss stats on each card)
- `src/shared/practice-topics.ts` (`cardsInPlay`)
- `src/client/pages/Practice.tsx`, a small toggle component
- `test/server/practice.test.ts`, `test/shared/practice-topics.test.ts`
- `tools/verify/flows/practice-weak-spots.mjs` (new, to avoid repeating LJA-14's `romaji.mjs` wording collision)
- `docs/explanation/rationale.md` (tie-break note, the one doc file this ticket may touch)

## Risks
- LJA-14's report notes changing Practice's count-line wording once broke `romaji.mjs`. "N weak spots from M topics" is new text; grepping flow files for literal matches before landing avoids a repeat.
- Tie-break correctness at the 20-card cap boundary (miss count desc, then most-recent-miss desc).

## Removed or simplified
`persistSelection(ids)` becomes `persistPracticeState(topicIds, weakSpotsOn)`, writing both URL params in one pass instead of adding a second read-URL/write-URL function next to it.
