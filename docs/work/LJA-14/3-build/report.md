# LJA-14 build report: Practice topic picker

## Goal
Replace the Practice tab's single-choice kind filter with a topic picker that mixes any combination of
already-learned course topics, across chapters, into one endless round.

## What changed and why
- `src/shared/cards.ts`: removed `practiceKindSchema`, `PracticeKind`, `PRACTICE_KINDS`. Selection is by
  topic (unit) id now, not by kind.
- `src/shared/api.ts`: `practiceDataSchema` is now `{ chapters: PracticeChapter[], cards: Array<cardFaces &
  { cardId, topicId }> }`. A chapter carries only its learned topics (`id`, `title`, `kind`, `learned`).
- New `src/shared/practice-topics.ts`: pure selection logic shared by the client and, per the ticket, meant
  for later tickets to reuse — `learnedTopicIds`, `topicIdsOfKind`, `encodeTopicSelection`/
  `parseTopicSelection`, `resolveTopicSelection` (explicit `?topics=` → legacy `?kind=` → stored choice →
  All; an explicit-but-empty `topics` resolves to All rather than an empty selection surviving reload),
  `selectedCardIds`.
- `src/server/practice.ts`: deleted `parsePracticeKind`/`practiceCounts`. `practiceTopics(db, userId)` groups
  learned units by chapter in course order with per-topic counts (inner joins, so untouched topics/chapters
  are absent by construction). `practiceCards(db, userId)` returns every learned card tagged with `topicId`,
  no kind filter.
- `src/server/http/app.ts`: `handlePractice` no longer reads the query string; it returns the whole learned
  set once (`cache-control: no-store`, 401 signed out unchanged).
- `src/client/pages/Practice.tsx`: fetches `/api/practice` once on mount, resolves the initial selection,
  writes it to `?topics=` (deleting any legacy `kind`) and to `localStorage` key
  `learn-japanese:practice-topics`. Selection changes re-filter in the browser with no refetch. Empty state
  keys off `chapters.length === 0`; a cleared selection shows a "choose a topic" message with no card and no
  Next/Show-answer. Count line reads "N cards from M topics". Deck, audio, reveal, keyboard and the schedule
  note are untouched.
- New `src/client/components/TopicPicker.tsx`: one collapsible `<details>` (closed by default, one-line
  summary), All/None and Kana/Kanji/Vocab/Grammar shortcuts, a per-chapter checkbox (indeterminate via a ref
  effect) and per-topic checkboxes with learned counts, all inside `<label>`s for accessible names and
  native keyboard support.

## Removed or simplified
Per the design doc: the whole "practice kind" concept (schema, server filter, client reconciliation effects)
is gone, replaced by one full fetch plus a client-side filter — no more refetch per selection change.

## How I proved it
- `npm run gates` exits 0: strict typecheck, biome lint+format, no-comments, unknown-at-boundary, knip,
  jscpd zero-duplication, full test suite (685 tests).
- `npm run build` compiles the client; `npm run docs` reports ok.
- Server behaviour on a seeded in-memory db: topics grouped by chapter in order with correct learned counts;
  untouched topics/chapters absent; another user's cards never returned; cards tagged with `topicId`;
  before/after row-count checks prove reads never write.
- Pure selection logic in `test/shared/practice-topics.test.ts`: encode/parse round-trips (including empty
  and garbage input), every `resolveTopicSelection` branch (explicit valid, mixed valid/invalid, explicit
  empty, legacy `?kind=` with and without learned topics of that kind, stored-choice fallback, full default),
  `selectedCardIds` filtering.
- `tools/verify/flows/practice.mjs` rewritten to seed learned cards across two chapters/three topics
  directly, then drive the real picker: lists topics under the right chapters with counts; unchecking one
  topic narrows the round immediately with no reload; the narrowed choice survives a reload; clearing to
  "None" shows the choose-a-topic state with no card controls; 320px layout and header checks; the existing
  no-repeat/again-soon/no-write checks carried over.

## Gate failures hit and resolved
- biome `ci` flagged line-wrapping differences in new/edited files — fixed with `npx biome format --write`.
- knip flagged an unused `PracticeTopic` export — removed it (the schema stays inline in `api.ts`).

## What a documentation reader now needs to know
- `/api/practice` no longer takes `?kind=`; it returns the full learned set (`{ chapters, cards }`) and the
  browser filters by topic.
- The chosen topics live in the URL as `?topics=<comma-separated unit ids>` and in `localStorage` under
  `learn-japanese:practice-topics`. An old `?kind=kanji` link still works and selects all learned kanji
  topics. A `?topics=` list with only unknown/unlearned ids, or an empty one, resolves to every learned
  topic.
- The count line's wording changed to "N cards from M topics".

## Not verified
The browser verify flow (`tools/verify/flows/practice.mjs`, via `node tools/verify/drive.mjs all`) is
written but could not be executed in this sandbox — no headless Chrome available. It needs to be run by the
orchestrator, with evidence (including the requested screenshots of the picker open/closed at desktop and
320px) saved to `.verify-evidence/orchestrator-drive.txt`. Every non-browser proof above was actually run
and passes.

## Bug fix round (orchestrator rejection)
`node tools/verify/drive.mjs all` failed on `[romaji]`: `gotoPractice` in
`tools/verify/flows/romaji.mjs` waited for `document.body.innerText.includes("in this selection")` after
navigating to `/practice?kind=kanji`, timing out. Root cause: that string was the old practice count line's
wording ("N cards in this selection" or similar); LJA-14 replaced it with "N cards from M topics", so the
condition could never become true again. `romaji.mjs` itself was untouched by the original LJA-14 diff — it
broke only because it depended on wording this ticket deliberately changed.
Fix: changed the wait condition to `innerText.includes("Show answer")`, the same "card is loaded and ready"
signal `practice.mjs` (also part of this ticket, already passing on the orchestrator's run) already uses at
its own `waitFor` — not a new convention, the established one in this codebase, and not tied to count-line
wording that may change again.
Verified: `npm run gates` green (685 tests). Headless Chrome is unavailable in this sandbox, so the browser
flow itself could not be rerun here; instead confirmed mechanically on the built client bundle
(`npm run build`) that it contains the literal string "Show answer" and no longer contains "in this
selection" anywhere — the exact condition that made the old wait impossible and the new one correct. The
orchestrator's next `drive.mjs all` run is the remaining, authoritative check.
