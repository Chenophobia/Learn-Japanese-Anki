# LJA-22: Talk review — build report

## What changed
- `src/shared/talk.ts`: `talkReviewRequestSchema`, `talkReviewSchema` (corrections ≤3, new
  words ≤5, encouragement ≤300 chars), `buildReviewInstructions`, `talkHistoryValid`,
  `TALK_REVIEW_MIN_USER_LINES`.
- `src/server/talk.ts`: `talkReview()` — one buffered `messages.create()` call with
  `output_config.format` set to `z.toJSONSchema(talkReviewSchema)`, parsed again with the same
  schema before anything is returned.
- `src/server/http/app.ts`: `POST /api/talk/review` — same guard chain as reply/start
  (same-origin, 401, 503 disabled), 400 under two user lines or over the existing
  turn/length bounds, 429/counts at the daily cap via the existing `talkTurnAllowed`/
  `recordTalkTurn`, 502 on a bad shape/refusal/upstream error.
- `src/client/pages/Talk.tsx`: "End and review" button (enabled at ≥2 user lines, off while
  streaming); pressing it locks the talk (`ended`) and shows a `ReviewPanel` — up to three
  corrections, "Nothing to correct" when the array is empty, up to five new words, one
  encouragement line, or an error with Retry. "New talk" clears it; nothing touches the DB.
- `test/support/stand-in-claude.ts`, `tools/verify/lib/stand-in-claude.mjs`: both stand-ins now
  answer a non-streaming request (`stream !== true` in the body) with a plain JSON `Message`
  instead of SSE, needed because the review call isn't streamed.

## Removed or simplified
- `handleTalkReply`'s and `handleTalkReview`'s identical cap-check/topic/known-words block
  became one `talkTurnBudget()` helper (also fixed a `jscpd` duplication-gate failure).
- `handleTalkReply`'s inline line-bounds check became the shared `talkHistoryValid()`, reused
  by review.
- The review's "nothing to correct" and daily-cap bookkeeping needed no new logic: an empty
  `corrections` array renders fixed copy, and the existing `talkTurnAllowed`/`recordTalkTurn`
  pair already treats "a turn" generically.

## How I proved it
- `npm test`: 1098/1098, including a new `POST /api/talk/review` suite (good answer, wrong
  shape, refusal, Claude error, daily-cap count, min-lines 400, 401, cross-origin 403).
- `npm run gates`: green (typecheck, lint/format, no-comments, external-data, unused
  exports/deps, duplication).
- `npm run docs`: green after the `rationale.md` addition.
- Extended `tools/verify/flows/talk.mjs`: ending a two-line talk shows the stand-in's
  corrections and encouragement (desktop + 320px), and a second isolated-tab run against a
  stand-in scripted with no corrections shows the nothing-to-correct message.

## Gate failures and how I resolved them
- Biome formatting/import-order on first `npm run gates` pass: fixed with `biome check --write`.
- `noExcessiveCognitiveComplexity` (20 > 15) on `Talk()`: found and removed a leftover
  duplicate `talk-error` block (an editing mistake, not just a lint dodge), then moved the
  review markup into its own `ReviewPanel` component, bringing it back under the limit.
- `knip` unused-exports: three schema bound constants didn't need to be exported outside
  `shared/talk.ts`; made them module-local.
- `jscpd` duplication: factored `talkTurnBudget()` as above.

## Not verified
- `talk.mjs` was not run through headless Chrome — the sandbox blocks it, as expected; the
  orchestrator's post-run check is the first real browser pass.
- The real Anthropic API was never called; all server and verify tests run against stand-in
  HTTP servers.

## Playbook
Followed the **Feature** playbook from `poteto-mode`.

## Addendum: merge conflict with main (Bug fix playbook)

**Broken:** after this branch was built, LJA-20 (Talk's VOICEVOX speech) merged into `main`,
touching the same files (`Talk.tsx`, `src/server/talk.ts`, `src/shared/talk.ts`, `app.ts`,
`CHANGELOG.md`, `rationale.md`, the test and verify files), so `git merge main` on this branch
produced 8 conflicted files. The orchestrator rejected the branch as unmergeable.

**Root cause:** both tickets added a sibling endpoint/state machine to the same `Talk()`
component and the same `talk.ts`/`app.ts` handlers, with no shared base commit between them to
diff from — an ordinary two-feature collision, not a logic defect in either ticket.

**Fix:** ran `git merge main`, resolved each conflict by keeping both features' code paths:
- `CHANGELOG.md`/`rationale.md`: kept both tickets' lines/bullets.
- `shared/talk.ts`/`app.ts`: kept both schemas/constants and both routes
  (`/api/talk/review` and `/api/talk/speech`).
- `Talk.tsx`: the two sides had each rewritten the render tail — LJA-20 replaced the plain
  `TurnBubble` with `CommittedBubble`/`StreamingBubble`/sentence-level speech, LJA-22 wrapped the
  footer in an `ended` ternary. Merged so `ended` still picks `ReviewPanel` vs. the speech-aware
  footer, and `newTalk()` resets both features' state. Re-extracted `TalkLog` and
  `ActiveTalkFooter` as components (mirroring the earlier `ReviewPanel` extraction) to bring
  `Talk()`'s cognitive complexity back from 19 to under the gate's limit of 15.
- `talk.test.ts`/`talk.mjs`/`stand-in-claude.{ts,mjs}`: kept both test suites and both verify
  scenarios; folded the end-and-review steps into main's `assertTalkFlow` (it already drives
  exactly two user lines) instead of keeping a second, duplicate `assertTalkFlow`; fixed
  `assertNothingToCorrect`'s calls to the file's current `click(cdp, selector)` helper signature,
  which had changed on `main` since this ticket wrote that function.

**Verified:** `npx tsc --noEmit` clean; `npm test` 1120/1120 (voice and review suites both run);
`npm run gates` green; `npm run docs` green. `node --check` on every edited `.mjs` file (no
headless Chrome available in this sandbox).

**Not verified:** the merged `talk.mjs` flow, same as above — not run through headless Chrome.
