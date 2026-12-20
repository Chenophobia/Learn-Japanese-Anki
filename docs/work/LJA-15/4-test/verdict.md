Verification complete. No processes left running.

## What I ran
- `sh scripts/gates.sh` — green: typecheck, lint, no-comments, JSON-boundary, knip, jscpd, **707 tests, 0 fail**.
- Read the full diff (`main...agent/LJA-15`), both work notes, the doc note, and the orchestrator's browser run at `.verify-evidence/orchestrator-drive.txt`.
- Grepped added TS/TSX for `as`, `any`, `!`, `@ts-*`, comments, and leftover `persistSelection` — none.
- Confirmed no stray server/verify process remains.

## What I found
- **Logic is sound.** `practiceCards` is a single read-only `SELECT` with a `LEFT JOIN review_logs` filtered to `rating = Again`, scoped by `reviewLogs.userId = userCards.userId`, grouped per card. `missCount = count(reviewLogs.id)` (0 for never-missed), `lastMissedAt = max(reviewedAt)`. The server test proves the sharp cases: Again+Again+Good yields `missCount 2` with the latest *Again* date (not the Good date), another user's Again does not leak, and non-Again ratings score 0.
- **`cardsInPlay`** composes `selectedCardIds` then filters to `missCount > 0`, sorts miss-count desc with ties on `lastMissedAt` desc, caps at 20. Does not mutate input. Unit tests cover on/off, topic+miss filtering, tie-break, and the 20-cap. ISO timestamps make `localeCompare` chronologically correct, and filtered cards always have a non-null date, so the `?? ""` never fires.
- **Orchestrator browser run passed all 11 flows**, including the new `practice-weak-spots` and the existing `practice` regression. The weak flow asserts, on the running app: the count line `1 weak spot from 1 topic`, the miss line `Missed 1 time, last on 2026-12-20`, the empty state with no card + a "Turn off Weak spots" offer, and that switching to a clean topic recalculates to empty.
- **Subtract/lean:** `persistSelection(ids)` was replaced by `persistPracticeState(topicIds, weakSpotsOn)` writing both URL params in one pass — a genuine merge, no second near-duplicate. No dead code. The one minor redundancy (`selectedCardIds` runs once for `topicCardIds` and again inside `cardsInPlay` when weak is off) is justified: `topicCardIds` is needed independently to tell "no topic chosen" (`ChooseATopic`) from "no weak spots" (`NoWeakSpots`).
- **Notes match code.** Design note, build report (including both bug-fix rounds on the verify flow), and the doc note all describe the real code. The duplicate-unit-title fix in `seedCleanTopic` (`titleCounts.get(u.title) === 1`) is present and matches the report.
- **Docs:** CHANGELOG gained one accurate `(LJA-15)` line; `rationale.md` gained the "second shaping of cards in play", chosen-vs-contributing topic count, and tie-break notes — all true against the code.

## What I could not check
- Headless Chrome cannot run in this sandbox, so I relied on the orchestrator's saved run for the live flows.
- **Done-check 1's URL/reload sub-part for the `weak` param specifically was not driven in the browser.** The flow toggles the switch (so off-by-default and functioning are observed) but never asserts `weak=1` in the address or a reload. The wiring in `persistPracticeState`/the load effect is identical to the topics param, whose reload survival *was* proven on the app (`practice` step 5b) — so it is sound by the diff, just not independently browser-driven here.
- Done-checks 4 and 8 were not re-driven inside weak mode, but the deck logic is unchanged (fed a different id list) and the feature is purely a different `SELECT`; the existing `practice` flow proves endless-shuffle/Again-soon (step 3–4) and no-writes (step 8), and the "reads never write" unit test backs it.

CHECK done-check 1: PASS - the orchestrator run showed the Weak spots switch present and off by default, toggling into results; its `weak=1` URL/reload persistence is proven by the diff and the identical topics-param reload observed in the practice flow, though not browser-driven for `weak` itself.
CHECK done-check 2: PASS - server tests confirm a miss is an Again-rated review, counted per card, with the latest Again date driving the tie-break.
CHECK done-check 3: PASS - the live run matched the regex "1 weak spot from 1 topic", and the cap-at-20/chosen-topic-count logic is unit-tested.
CHECK done-check 4: PASS - the deck logic is unchanged and only fed a different id list; the existing practice flow proves shuffle order and "Again soon" on the running app.
CHECK done-check 5: PASS - the live run showed "Missed 1 time, last on 2026-12-20" on the turned weak card.
CHECK done-check 6: PASS - the live run showed "No weak spots here" with no card controls and a "Turn off Weak spots" offer for a zero-miss topic.
CHECK done-check 7: PASS - switching topics while on recalculated to the empty state on the running app, and turning off restores `cardsInPlay`'s full selection by the same memo path.
CHECK done-check 8: PASS - the whole feature is one read-only SELECT; the "reads never write" unit test and the practice flow's before/after row counts (step 8) confirm no write.
CHECK done-check 9: PASS - all 11 verify flows passed, including the full LJA-14 practice flow.
CHECK typing: PASS - no `any`, no non-null assertion, no `as` beyond none, no `@ts-*`; `satisfies PracticeData` is the only assertion-like construct and it is sound.
CHECK comments: PASS - no comment was added to any TS or TSX file.
CHECK subtract: PASS - `persistSelection` was merged into `persistPracticeState`, writing both URL params in one pass rather than adding a second function.
CHECK lean: PASS - no near-duplicate or dead code; the one repeated `selectedCardIds` call serves a distinct empty-state distinction.
CHECK notes: PASS - the design note and build report, including both verify-flow bug-fix rounds, match the committed code.
CHECK docs: PASS - CHANGELOG and rationale.md accurately describe the switch, the cap, the chosen-topic count, and the tie-break, and nothing on other pages became untrue.

VERDICT: PASS+NOTES
