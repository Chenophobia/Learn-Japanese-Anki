# LJA-15 build report: Practice weak spots

## What changed
- `src/server/practice.ts`: `practiceCards` now `LEFT JOIN`s `review_logs` (filtered to `rating = Again`), grouped per card, adding `missCount`/`lastMissedAt` to each row. Still a single `SELECT`, still read-only.
- `src/shared/api.ts`: `practiceCardSchema` carries `missCount: number` and `lastMissedAt: string | null`.
- `src/shared/practice-topics.ts`: added `cardsInPlay(cards, topicIds, weakSpotsOn)`, a pure function composing the existing `selectedCardIds` with a filter/sort(miss count desc, then most-recently-missed desc)/cap-at-20 step when weak spots is on.
- `src/client/pages/Practice.tsx`: a `weakSpotsOn` toggle, persisted in `?weak=1` next to `?topics=`; `cardIds` now comes from `cardsInPlay`; a distinct empty state (`NoWeakSpots`) when the chosen topics have zero misses; the count line reads "N weak spots from M topics" when on; a turned card shows its miss line below the card. Extracted `PracticeRound`, `summaryLine`, `missedLine` to keep the component under the complexity gate.
- `src/client/components/WeakSpotsToggle.tsx`: a labeled checkbox next to the topic picker.
- Tests: `test/server/practice.test.ts` (miss counting, user isolation, non-Again ratings score zero), `test/shared/practice-topics.test.ts` (`cardsInPlay` on/off, filtering, tie-break, 20-card cap).
- `tools/verify/flows/practice-weak-spots.mjs`: rates one new card "Again" through the real Study UI, seeds a second zero-miss topic directly (matching `practice.mjs`'s existing seeding convention), then in Practice asserts the weak-only round, the miss line, and the empty state for the clean topic. Kept separate from `practice.mjs` since LJA-14's report flagged a prior wording collision across flow files.
- `docs/explanation/rationale.md`: three lines under Practice — weak spots as a second shaping of "cards in play" (not a new fetch), the topic count in the line being the chosen count not the contributing count, and the tie-break rule.

## Removed or simplified
`persistSelection(ids)` became `persistPracticeState(topicIds, weakSpotsOn)`, writing both URL params in one pass instead of adding a second near-duplicate function.

## How I proved it
- `npm run gates` — green (typecheck, lint, no-comments, JSON-boundary check, knip, jscpd, 707 tests).
- `npm run docs` — green, unaffected (only `rationale.md` touched, the documented exception).
- New unit tests cover the SQL aggregation (counts only this user's `Again` ratings, zero for Hard/Good/Easy, latest date) and the pure `cardsInPlay` logic (on/off, topic+miss filtering, tie-break, the 20-cap).
- Dry-imported the new verify flow module (`node --experimental-strip-types -e "import(...)"`) to confirm it parses and its imports resolve.

## Gate failures and how I resolved them
- Biome flagged `Practice()` at cognitive complexity 21 (max 15) after the first pass. Fixed by extracting `summaryLine`, `missedLine`, and the whole "ready" render branch into a `PracticeRound` component, moving the nested boolean/ternary logic out of the page component instead of simplifying it in place.

## What I could not verify
- The new browser flow (`practice-weak-spots.mjs`) cannot run in this sandbox (no headless Chrome). It is written to the same conventions as `practice.mjs`/`study.mjs`, dry-imports cleanly, and is picked up automatically by `node tools/verify/drive.mjs all`; the orchestrator's run is the first real execution.
- Visual alignment of the new "Weak spots" toggle next to the topic picker (flex row, `pt-4` offset) is unverified in an actual browser.

## Bug fix round
The orchestrator's `drive.mjs all` run failed `practice-weak-spots`: after the first topic switch passed (exactly 1 weak spot from 1 topic, with its miss line), switching to the clean topic never showed "No weak spots here" within 5s. The suspect code was `selectOnlyTopic`, a helper unique to this new flow that clicked the picker's "None" shortcut and then re-checked one box — a two-step "clear everything, re-add one" dance not used anywhere else in the existing, already-proven flows (`practice.mjs` only ever toggles one named topic at a time via `setTopicChecked`). Rather than guess at the exact race without a browser to re-run, I removed the "None"-based path entirely and rebuilt both topic switches as explicit, individually-proven `setTopicChecked(cdp, title, checked)` calls — uncheck the clean topic to isolate the missed one, then later uncheck the missed one and check the clean one. `npm run gates` is still green (only this file changed) and the module still dry-imports cleanly; I cannot run the browser flow myself in this sandbox, so the orchestrator's next `drive.mjs all` run is the real check.
