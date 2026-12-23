# LJA-34 build report

## What changed and why
- The call has an `asking` phase while `getUserMedia` is open. After 500 ms the page says "Allow the microphone
  to start the call". After 60 s it ends with a line that says how to allow it (`liveCall.ts`).
- `microphoneEnd` gives refused, none found and in use their own lines. Any other cause says it did not start.
- With no `navigator.mediaDevices`, the page says to open it in Chrome, Edge or Safari.
- Status and end lines use `text-balance`, so no single word is left on a line.

## Removed or simplified
- The `null` connecting deadline and its check, and the second assignment of the first-address deadline.
- The refused-microphone check moved out of the service-failure check in the `talk` flow.

## Proof
- Red first (check-result-1): on the old code `talk` failed, the question line never showed.
- Final code: `npm run gates` ends `gates: ok`; all 18 flows pass (check-result-4).
  - Question line after 526 ms. With permission given: "Connecting…", "Listening", "Speaking".
  - Hang up and the 60 s end both switch off a microphone that is granted afterwards.
  - `responsive-talk`: every line fits at 6 sizes in both themes, controls at least 44 by 44.
- A read-only review by a second agent found no correctness bug.
- Before: `.verify-evidence/before-microphone-question.png`. After: `responsive-talk-asking-390x844-light.png`.
  Each line at 390x844 and 1180x820: `responsive-talk-<state>-<size>-<theme>.png`.

## Gate failures and refusals
- Typecheck: a two-literal tag did not narrow in `Talk.tsx`. `asking` became its own union member.
- check-result-2 failed on two faults in my test code (status order, oldest held request answered). Fixed.
- A compound `sed` command was refused. I used the edit tool.

## Not verified
- No real Safari, iPhone, Edge or Firefox, and no real permission prompt: the test page holds the request open.
- No real missing or busy device, and no real in-app browser. Those errors are thrown by the test.
- A granted microphone that takes over 500 ms to open will show the line briefly.
- Not changed, found in review: with WebRTC switched off, `new RTCPeerConnection()` throws after the
  microphone was asked for, and no line shows. This predates the ticket.

## For the documentation writer
- Behaviour: Talk asks for the microphone on screen, gives up after 60 s, and names five microphone problems.
- A CHANGELOG entry is needed. The runbook's Talk section may list the new lines.
- `rationale.md` already has the reason for 500 ms and 60 s.
