# LJA-31 design

## Found
- `liveCall.ts` sends `offer.sdp`, made before gathering, so the offer holds no address.
- `meansNoCredit` knows only `insufficient_quota`.
- `parseCallEvent` calls `JSON.parse` unguarded; both message listeners in `liveCall.ts` use it.
- `session.closed` with `content` falls through to "lost".
- `PARTNER_GUIDE` has no policy headings, and the studied words are appended at its end.

## Shapes considered
- Gathering limit: (a) a second `setTimeout` racing the gathering promise; (b) one `deadline` on the
  connecting phase, read by the existing tick. Chose (b): one timer checks every limit, `end()` already
  turns the microphone off, and a browser check can skip the clock past it.
- Words and headings: (a) append words last, where they read as delegation policy; (b) words between the
  guide and the three headings, their bytes counted first. Chose (b).
- Non-JSON: guard inside `parseCallEvent` (both listeners fixed at once), not at each listener.
- No credit: a set of the six codes read from `code`; the `type` fallback stays.

## Removed or simplified
- `createOffer()` plus the `offer` variable: `setLocalDescription()` makes the offer itself, so no stale
  offer is left to send.
- `offeredAt` plus its own arithmetic in `tick` becomes one `deadline` used for gathering and connecting.
- The early return for no words in `callInstructions`.

## Files
`src/client/call/liveCall.ts`, `src/shared/call.ts`, `src/server/call.ts`, their tests,
`tools/verify/flows/talk.mjs`, `tools/verify/lib/call.mjs`, `tools/verify/lib/stand-in-openai.mjs`,
`docs/explanation/rationale.md`. The 30 minute and 2 minute sentence (done-check 6) belongs to the
documentation writer; the build report asks for it.

## Risks
- Parameterless `setLocalDescription` on an iPhone is not checked here.
- Gathering cannot be made slow in real Chrome; the check fakes `iceGatheringState` in the page.
- Only the stand-in is exercised. No real call is made.
