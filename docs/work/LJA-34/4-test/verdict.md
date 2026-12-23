# Verdict on LJA-34: Talk says when it is waiting for the microphone

The goal is that somebody who presses Call without having allowed the microphone sees at once what to do, and never waits without an end. The change does that. I found no fault in the code, only one naming slip in the design note and one possible addition to the docs.

**I did not drive the page in a browser myself.** The done-check results come from the orchestrator's real Chrome run. It started after the last code commit (`2b9e4e5`), and only `CHANGELOG.md` and a work note changed after that.

## What I ran
- **Gates:** `sh scripts/gates.sh` exits 0 with `gates: ok`, 1102 tests passed and 0 failed.
- **Orchestrator's check:** I read `.verify-evidence/orchestrator-check.txt`. All 18 flows passed, including `talk` and `responsive-talk`.
- **Screenshots:** I looked at nine, covering the asking, unanswered, refused, not-found, in-use and no-media-devices lines. Between them they cover all five sizes and both themes, though not every line at every size. All were readable and nothing was cut off.
- **Error causes:** I ran the shipped mapping with eight error names, five of which the author did not test. The unlisted ones all give the "did not start" line, never a false "blocked".
- **Live server:** I started the app on port 7670. The served page loads the new build with all the new lines, and no response header blocks the microphone.

## What I found
- **Logic, by reading:** the browser is still asked for the microphone directly in the press on Call. A late grant is switched off, and a late refusal changes nothing. Time spent on the question does not count towards the connecting limit.
- **Escape hatches:** the change adds no type assertions, and no comments in TypeScript or JavaScript.
- **Note 1:** the design note calls the ending without media devices `no-media`. The code calls it `no-media-devices`.
- **Note 2:** `docs/reference/configuration.md` lists the 30-minute and 2-minute call limits, but not the 60-second wait. Nothing there is untrue, and the changelog and the rationale both give the 60 seconds.

## What I could not check
- **My own break-it runs of the page:** I wrote a script for them, but the permission layer refused to let me save it or run it inline. It would have tried an old question answered during a new call, Mute during the question, a grant at 59 seconds, and leaving Talk during the question. For these I have only the code reading.
- **Real devices and prompts:** no Safari, iPhone, Edge or Firefox was tried, and no real permission prompt or busy microphone. The test page holds the request open and throws the errors. Only the refusal in the `talk` flow uses Chrome's own permission setting.
- **Slow microphones:** one that is already allowed but takes over half a second to open will show the line briefly. The build report says so too.

I stopped the server I started and removed my temp files, and no tracked file changed. A process still listens on port 7670. It runs from the LJA-16 checkout and is not mine, so I left it alone.

CHECK done-check 1: PASS - In the orchestrator's Chrome run the line replaced "Connecting…" 517 ms after pressing Call.
CHECK done-check 2: PASS - In that run the line changed to "Connecting…" and the call went live, and with permission already given the line never appeared.
CHECK done-check 3: PASS - In that run the attempt ended after 60 seconds on a skipped clock with the "not allowed" line and the Call button, and a later grant was switched off.
CHECK done-check 4: PASS - In that run missing, refused and in-use microphones each showed their own line, and my run of the mapping agrees.
CHECK done-check 5: PASS - In that run a page without media devices said to open it in Chrome, Edge or Safari.
CHECK done-check 6: PASS - In that run Hang up worked while the question was open and a later grant was switched off.
CHECK done-check 7: PASS - The responsive flow measured every line at all five sizes in both themes with controls at least 44 by 44, and the nine screenshots I viewed agree.
CHECK done-check 8: PASS - The orchestrator's run of the full check on the final code ends with "18 flow(s) passed".
CHECK typing: PASS - The gates pass and the diff adds no any, no non-null assertion, no type assertion and no ts-ignore or ts-expect-error.
CHECK comments: PASS - The comment gate passes and a scan of the added lines found no comment.
CHECK subtract: PASS - The empty connecting deadline with its check and a repeated deadline assignment are gone, and the refused-microphone check was moved instead of copied.
CHECK lean: PASS - The new wait uses the existing timer and the existing table of end lines, and I found no near-duplicate or dead code.
CHECK notes: PASS - Both notes describe what the code does, apart from the design note's shorter name for one ending.
CHECK docs: PASS - The changelog and rationale match the code and no page became untrue, though the configuration page could also mention the 60-second wait.

DECIDED: Talk asks you to allow the microphone after half a second without an answer, so people who already allowed it normally never see that line.
DECIDED: Talk gives up after 60 seconds without an answer, says how to allow the microphone, and switches off a microphone that is allowed later.
DECIDED: Each microphone problem has its own line with what to do, and an unknown cause says that the microphone did not start instead of calling it blocked.

VERDICT: PASS+NOTES
