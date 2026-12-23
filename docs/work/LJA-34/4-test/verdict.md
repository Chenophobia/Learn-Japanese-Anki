# Verdict on LJA-34: Talk says when it is waiting for the microphone

The goal is that someone who presses Call without having allowed the microphone sees at once what to do, and never waits without an end. The change does that, and I found no fault in the code. Two statements in the build report are inaccurate; neither affects users.

**I did not drive the running app myself.** The done-check results come from the orchestrator's real Chrome run, which I read. It finished at 20:53:45, after the last commit to app code or tests (20:49:40). Only notes and documentation changed after that commit.

## What I ran
- **Gates:** `sh scripts/gates.sh` exits 0 with `gates: ok`, 1104 tests passed and 0 failed.
- **Call tests:** all 11 tests in `test/shared/call.test.ts` pass on their own.
- **Error names the author did not test:** I ran the real `microphoneEnd` with `SecurityError`, `OverconstrainedError`, `constructor`, `__proto__`, an empty name, a `TypeError` and `undefined`. All of them end as "The microphone did not start", and none is wrongly called blocked.
- **Orchestrator's check:** all 19 flows passed, including `talk`, `responsive-talk`, `responsive-cards` and `update`.
- **Pictures:** I viewed five Talk pictures and the before and after of the card. The Talk lines are readable and not cut off. The card's two-line meaning was cut off before and is whole now.
- **Diff:** I read the source and test changes and scanned the added lines for escape hatches and comments. No gate, workflow, database or `package.json` file changed.

## What I found
- **Logic, by reading only:**
  - The microphone is still requested directly in the press on Call.
  - A late grant is switched off.
  - An old question answered during a new call affects only the old attempt.
- **Note 1, wrong number:** the build report says the longest vocabulary meaning has 27 letters. It has 36: "at, location of action / by means of". The fix should still cover it, because the test text has 39 characters and fits on two lines.
- **Note 2, overstated test:** the report says all 20 practice cards were checked "with a two-line meaning". The flow does visit all 20, but it only lengthens the meaning on vocabulary cards. Its selector skips grammar and kana cards, which were checked with their own text. Grammar meanings run up to 38 characters.
- **Card fix in this ticket:** it is unrelated to Talk, but the fault made done-check 8 fail by chance, and the design note says so.
- **Documentation:** the changelog and rationale match the code. As an optional addition, `docs/reference/configuration.md` lists the 30-minute and 2-minute call limits but not the 60-second wait.

## What I could not check
- **My own break-it runs of a call:** I wrote a script to run the real `liveCall.ts` against a faked browser, but saving it was refused twice, so I stopped. It would have tried:
  - Mute during the question
  - a grant just before 60 seconds
  - a double press
  - an old question answered during a new call
  - the computer sleeping during the question
- **A signed-in server:** creating the temporary user needed an approval nobody could give, so I started no server.
- **Real prompts and devices:** no Safari, iPhone, Edge or Firefox was tried, and no real missing or busy microphone. The test page fakes those, except one refusal that uses Chrome's own permission setting.
- **CI's Linux fonts:** the card fix was measured on a Mac only.
- **Slow microphones:** one that is already allowed but takes over half a second to open will show the line briefly. The design note says so too.

Nothing listens on ports 7660 to 7669, the working tree is clean, and I removed my scratch file.

CHECK done-check 1: PASS - In the orchestrator's Chrome run the line replaced "Connecting…" 524 ms after pressing Call.
CHECK done-check 2: PASS - In that run the line changed to "Connecting…" and the call went live, and with permission already given the line never appeared.
CHECK done-check 3: PASS - In that run the attempt ended after 60 seconds on a skipped clock with the "not allowed" line and the Call button, and a later grant was switched off.
CHECK done-check 4: PASS - In that run missing, refused and in-use microphones each showed their own line with what to do.
CHECK done-check 5: PASS - In that run a page without media devices said to open it in Chrome, Edge or Safari.
CHECK done-check 6: PASS - In that run Hang up worked while the question was open, and a later grant was switched off.
CHECK done-check 7: PASS - The responsive flow measured every line at six sizes, including the five in the ticket, in both themes with controls at least 44 by 44.
CHECK done-check 8: PASS - The orchestrator's run of the full check on the final code ends with "19 flow(s) passed" and exit 0.
CHECK typing: PASS - The gates pass and the diff adds no any, no non-null assertion, no type assertion and no ts-ignore or ts-expect-error.
CHECK comments: PASS - The gates pass and my scan of the added lines found no comment.
CHECK subtract: PASS - The empty connecting deadline and its check are gone, the refused-microphone browser check was moved instead of copied, and the card fix only takes spacing away.
CHECK lean: PASS - The wait uses the existing timer and table of end lines, the card check reuses the flow's own helpers, and I found no dead code.
CHECK notes: PASS - Both notes describe the app's behaviour correctly, though the build report gives a wrong longest meaning and overstates which cards were tested with two lines.
CHECK docs: PASS - The changelog and rationale match the code and no page became untrue, though the configuration page could also mention the 60-second wait.

DECIDED: Talk asks you to allow the microphone after half a second without an answer, gives up after 60 seconds, and switches off a microphone that is allowed later.
DECIDED: Each microphone problem has its own line with what to do, and an unknown cause says that the microphone did not start instead of calling it blocked.
DECIDED: On small phones the cards have tighter spacing, so a meaning that needs two lines can be read whole without smaller text.

VERDICT: PASS+NOTES
