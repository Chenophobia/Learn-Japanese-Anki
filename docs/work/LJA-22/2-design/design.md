# LJA-22: Talk review — design

## Found
LJA-19 left `knownWords(db, userId)`, `talkTurnAllowed`/`recordTalkTurn`, `talkModel()`,
`requireTalkUser`, and the `TalkTurn`/`talkTopicById` shapes exactly where a review needs them.
The SDK (1.23.0) supports `output_config.format: { type: "json_schema", schema }` for a one-shot
`messages.create()`, giving a fixed shape without the raw-JSON-in-words the ticket rules out.
`zodOutputFormat()` needs full `zod`, but this repo's schemas are `zod/mini`; `zod/mini` exports
`z.toJSONSchema()` directly, so one schema serves both the API call and the server's own check —
no second schema, no new dependency. The stand-in Claude servers (test and verify) only ever
emit SSE; a non-streaming `create()` call needs a plain-JSON reply path added to both.

## Shapes considered
- **Model free-texts "nothing to correct"** vs. **empty `corrections` array, fixed client copy.**
  Chose the array: matches "checked against a fixed shape" and never trusts generated prose for
  a case the ticket calls out as a hallucination risk.
- **New endpoint owns its own daily-cap counter** vs. **reuse `talkTurnAllowed`/`recordTalkTurn`.**
  Reused: they're already generic over "a turn", not "a reply".
- **Stream the review like a reply** vs. **one buffered request/response.** Buffered: the ticket
  wants the full answer checked server-side before anything reaches the browser, which a stream
  can't do; also matches the done-check's "one request" framing.

## Files touched
- `src/shared/talk.ts`: review request/response schemas, `buildReviewInstructions`.
- `src/server/talk.ts`: `talkReview()`; factor the reply/review line-bounds check into one helper.
- `src/server/http/app.ts`: `handleTalkReview`, `/api/talk/review` route.
- `src/client/pages/Talk.tsx`: End-and-review button, ended state, review panel, retry.
- `test/support/stand-in-claude.ts`, `tools/verify/lib/stand-in-claude.mjs`: non-streaming replies.
- `test/server/http/talk.test.ts`, `tools/verify/flows/talk.mjs`, `docs/explanation/rationale.md`.

## Removed or simplified
`handleTalkReply`'s line-count/length check becomes a shared `talkHistoryValid()` used by both
handlers, instead of a second copy of the same bounds check for review.

## Risks
- The stand-in's non-streaming path must match the real SDK's non-stream `Message` shape closely
  enough that `.create()` parses it — same class of risk LJA-19 flagged for the SSE path.
- Headless Chrome cannot run in this sandbox; `talk.mjs`'s new assertions are written and
  reviewed here but not executed — the orchestrator's post-run check is the first real pass.
