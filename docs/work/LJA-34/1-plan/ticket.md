# Talk says when it is waiting for the microphone

Version: fix
Preview: /talk
Short name: Microphone hint in Talk
In one sentence: When the browser still needs your permission for the microphone, Talk now says so instead of only showing "Connecting…".

## Goal
Somebody who presses Call and has not given the browser the microphone sees at once what to do, and never waits on "Connecting…" without an end.

## Done-check (must be able to pass or fail)
On the running app, signed in, with the stand-in service:
1. While the browser's microphone question is open and unanswered, the page shows a line that asks the user to allow the microphone, in place of "Connecting…". It appears within one second of pressing Call.
2. When the microphone is allowed, the line changes to "Connecting…" and the call starts as today. When the browser already has permission, the microphone line does not flash up.
3. If the question is still unanswered after 60 seconds, the attempt ends with one line that says the microphone was not allowed and how to allow it, and the Call button is back. A microphone that is allowed after that is switched off again at once.
4. No microphone found, microphone refused, and microphone in use by another program each show their own plain line with what to do.
5. A browser that offers no microphone at all (no media devices on the page) shows a line that says to open the page in Chrome, Edge or Safari, instead of failing silently.
6. Hang up works during the wait.
7. The page fits at 320x568, 390x844, 844x390, 820x1180 and 1180x820 with each of these lines, in both themes, and every control stays at least 44 by 44 px.
8. `node tools/verify/drive.mjs all` passes.

## Proof wanted
- `npm run gates` output, green.
- The `talk` browser flow covers points 1 to 6, with a microphone request that the test holds open, answers and refuses.
- Screenshots of each line at 390x844 and 1180x820.

## Known
- Found on 2026-12-23 by reading the code while looking into another fault in Talk; nobody has run into it yet. In `src/client/call/liveCall.ts` the deadline of a call that is connecting stays `null` until `getUserMedia` has answered, so an unanswered question waits for ever. After that the limits are 10 seconds for the first network address and 20 seconds for the start, and they work.
- Today every failure of `getUserMedia` ends as `mic-refused`, whatever its cause. The browser names the causes: `NotAllowedError` for refused, `NotFoundError` for none found, `NotReadableError` for in use by another program.
- `navigator.mediaDevices` is missing altogether in some browsers inside other apps, and on a page that is not served over https.
- Safari on iPhone and iPad may ask again at every call, also when the user allowed it before, and does not always tell the page in advance whether it will ask. For point 2 a short delay before the line shows is enough, within the one second of point 1.
- The microphone has to be asked for directly in the press on Call, or Safari refuses the sound.
- A real call to the service works: it was tested on 2026-12-23.

## Limits of this ticket
- Nothing about a call is stored, and no sound or transcript is logged.
- No new dependency, no change to the database, and no change to the `scripts` section of `package.json`.
- How an open page gets a new version, and the "Loading…" of the other pages, belong to another ticket; leave them alone.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/LJA-34`. Do not push.
