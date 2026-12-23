# LJA-34 design

## Found
- `liveCall.ts`: the phase is `connecting` with `deadline: null` until `getUserMedia` answers, so it waits for ever.
- Any rejection becomes `mic-refused`, including the TypeError thrown when `navigator.mediaDevices` is missing.
- A late grant is already switched off (`isOver()` then `stopMicrophone()`), and `end` acts once.

## Shapes considered
- A second `setTimeout` pair beside the deadline: two more timers to clear, against the one-timer rule.
- `navigator.permissions.query`: Safari does not always say in advance, so the delay is needed anyway.
- An `asking` phase of its own, checked by the existing tick. Chosen.

## Chosen
- `Phase` gains `asking { pressedAt }`. `connecting.deadline` becomes a plain number.
- After 500 ms in `asking` the page state is `asking`. The tick is 250 ms, so the line shows by 750 ms.
  A granted microphone answers sooner, so nothing flashes.
- After 60 s in `asking` the call ends as `mic-unanswered`.
- `microphoneEnd(error)` in `shared/call.ts` maps the browser's error name to an ending through a table.
  An unlisted name gets its own "did not start" line, not a false "blocked".
- No `navigator.mediaDevices`: `startCall` ends at once as `no-media-devices`, before it creates anything.

## Merging main (LJA-33, the page reloads itself)
- It waits while `callOpen()` is true. That is set on the press, so the microphone question is covered.
- One conflict, `CHANGELOG.md`: both lines stay. One added check in `tools/verify/flows/update.mjs`.

## Removed or simplified
- The `null` deadline and its null check in `tick`.
- The second assignment of the first-address deadline after `setLocalDescription`.
- The talk flow's refused-microphone check moves beside the other microphone checks, not duplicated.

## Files
`src/client/call/liveCall.ts`, `src/shared/call.ts`, `src/client/pages/Talk.tsx`, `test/shared/call.test.ts`,
`tools/verify/lib/call.mjs`, `tools/verify/flows/talk.mjs`, `tools/verify/flows/responsive-talk.mjs`,
`docs/explanation/rationale.md`.

## Risks
- A granted microphone slower than 500 ms (an old phone) shows the line briefly.
- The held question is faked in the test page. Real Safari and iPhone prompts cannot be driven here.
