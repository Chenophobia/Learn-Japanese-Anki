I have everything I need. Summary of what I ran and found.

**What I ran**
- `sh scripts/gates.sh` → `gates: ok`, exit 0 (strict typecheck, biome, no-comments, unknown-at-boundary, knip, jscpd, 685 tests pass). The test run stands up a real HTTP server (`app.test.ts`) and hits `/api/practice`.
- `node scripts/check-docs.mjs` → `docs: ok (11 pages)`.
- Read the orchestrator's browser run `.verify-evidence/orchestrator-drive.txt` → all 10 flows PASS, including `[practice]` and `[romaji]`, with screenshots of the picker open/closed at desktop and 320px present.
- Read the full diff, the new shared module, server/client code, tests, design note, build report, and doc note.
- Attempted an independent live server on :7660 with a throwaway `DATA_DIR` to re-check 401/no-store myself; the process launch required interactive approval so I did not force it. Done-check 9's HTTP surface is instead covered by the real-HTTP `app.test.ts` assertions I executed via gates. No server process was left running (every start was blocked, nothing to stop).

**What I found**
- No escape hatches added (no `any`, `!`, `as` beyond `as const`, no `@ts-`). `unitKindSchema.parse(row.unitKind)` is the correct parse-at-boundary for a DB text column; `sql<number>` is the established pattern across `queue.ts`/`stats.ts`/`progress.ts`, not a new assertion.
- No comments in added TS/TSX.
- Subtract-before-add holds: the whole "practice kind" concept (schema/type/const, server `parsePracticeKind`/`practiceCounts`, client `KindFilter`/`totalLearned`/two reconciliation effects, the `?kind=` query plumbing) is gone — `grep` finds zero leftover references. The per-change refetch is replaced by one full fetch + pure client filter.
- No near-duplicates: selection logic lives once in `src/shared/practice-topics.ts` and is reused by the client and `TopicPicker`.
- Design note and build report match the code. The build report's romaji-fix rationale is confirmed real: the orchestrator's `[romaji]` flow passes.
- Docs match: CHANGELOG line is accurate, and the rationale correctly captures the one non-obvious behavior (`?topics=`-resolves-to-nothing → All, vs live "None" stays empty) — both match `resolveTopicSelection` and `selectTopics([])`.

**What I could not check live myself:** the browser flows (no headless Chrome in the sandbox) — relied on the orchestrator's drive evidence as permitted. Done-check 6's "header brings back last choice" and legacy/invalid `?kind=`/`?topics=` paths were verified by code reading + unit tests, not a live click (reload-survival was driven live).

```
CHECK done-check 1: PASS - orchestrator drive step 1/2 shows the picker listing learned topics under their chapters in place of the kind filter.
CHECK done-check 2: PASS - inner-join queries plus server tests and drive confirm only learned topics/chapters appear and no unlearned card is served.
CHECK done-check 3: PASS - picker-open screenshots and code show per-chapter select-all (indeterminate ref), All/None and kind shortcuts across chapters and kinds.
CHECK done-check 4: PASS - drive step 3/5 shows exactly the chosen topics' cards shuffled with no immediate repeat and the "N cards from M topics" count line.
CHECK done-check 5: PASS - drive step 5 re-filters with no reload and step 7 shows the choose-a-topic state with no Next/Show-answer.
CHECK done-check 6: PASS - drive step 5b proves reload survival; legacy ?kind=, invalid-ids→All and header-stored-choice are covered by resolveTopicSelection unit tests and the code.
CHECK done-check 7: PASS - drive step 6 and the 320px screenshots show the picker fits without sideways scroll, closed by default, built from native label/checkbox/button/summary with focus rings.
CHECK done-check 8: PASS - drive confirms shuffle/no-repeat, again-soon, no-write, empty state, and the romaji and card-audio flows still pass; the schedule note stays in Practice.tsx.
CHECK done-check 9: PASS - app.test.ts (run via gates) asserts 401 + cache-control:no-store signed out and unchanged user_cards/review_logs after repeated reads; drive step 8 confirms tables unchanged.
CHECK typing: PASS - the diff adds no any, non-null assertion, unsound cast, or ts-ignore/expect-error; boundary data is parsed with zod.
CHECK comments: PASS - no comment added to any TypeScript or TSX file in the diff.
CHECK subtract: PASS - the entire practice-kind concept, its server filter, query plumbing and client reconciliation effects were removed and replaced by one fetch plus a pure filter.
CHECK lean: PASS - selection logic lives once in practice-topics.ts and is reused; knip/jscpd are green and no leftover kind code runs.
CHECK notes: PASS - the design note and build report accurately describe the code, including the verified romaji-flow fix.
CHECK docs: PASS - CHANGELOG, rationale and the docs set match the code; check-docs reports ok (11 pages) and no checked page still names the old kind filter.
```

VERDICT: PASS
