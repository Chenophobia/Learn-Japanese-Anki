# LJA-34 build report
## What changed and why
- The call has an `asking` phase while `getUserMedia` is open. After 500 ms the page says "Allow the microphone
  to start the call". After 60 s it ends with a line that says how to allow it (`liveCall.ts`).
- `microphoneEnd` gives refused, none found and in use their own lines. Any other cause says it did not start. With no `navigator.mediaDevices`, the page says to open it in Chrome, Edge or Safari.
  Status and end lines use `text-balance`, so no single word is left on a line.

## Removed or simplified
- The `null` connecting deadline and its check, and a repeated deadline assignment. In the `talk` flow the
  refused-microphone check moved out of the service-failure check.

## Proof
- Red first: on the old code `talk` failed, the question line never showed.
  - Question line after about 525 ms. With permission given: "Connecting…", "Listening", "Speaking".
  - Hang up and the 60 s end both switch off a microphone that is granted afterwards.
  - `responsive-talk`: every line fits at 6 sizes in both themes, controls at least 44 by 44.
- A second agent's read-only review found no correctness bug. Screenshots: `.verify-evidence/responsive-talk-<state>-<size>-<theme>.png`.

## Merge with main (LJA-33)
- One conflict, `CHANGELOG.md`: both lines kept. The code merged cleanly.
- The page's own reload waits for an open call, and the microphone question counts as one. The `update` flow
  now checks that. No red run for it: main has no microphone question to hold.
- On the merged tree `npm run gates` ends `gates: ok` and all 19 flows pass (check-result-1 of this try).

## Gate failures and refusals
- Typecheck: a two-literal tag did not narrow in `Talk.tsx`. `asking` became its own union member.
- check-result-2 failed on two faults in my test code (status order, oldest held request answered). Fixed.
- Two shell commands were refused (compound `sed`, command substitution). I used plain tools instead.

## Not verified
- No real Safari, iPhone, Edge or Firefox, and no real permission prompt: the test page holds the request open.
  A granted microphone that takes over 500 ms to open will show the line briefly.
  No real missing or busy device or in-app browser. The test throws those errors.
- Not changed, found in review: with WebRTC switched off, `new RTCPeerConnection()` throws after the
  microphone was asked for, and no line shows. This predates the ticket.
## For the documentation writer
- Talk asks for the microphone on screen, gives up after 60 s, and names five microphone problems.
  `CHANGELOG.md` and `rationale.md` already say so. The runbook's Talk section may list the lines.
