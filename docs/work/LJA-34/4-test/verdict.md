# Verdict on LJA-34: Talk says when it is waiting for the microphone

The goal is that someone who presses Call without having allowed the microphone sees at once what to do, and never waits without an end. The change does that, and I found no fault in the code. There is one wrong claim in the author's notes and one optional docs addition.

**I did not drive the running app or complete any break-it runs of my own.** The done-check results below come from the orchestrator's real Chrome run, which I read. That run finished after the last code commit (`e228811`), and only a work note changed after it.

## What I ran
- **Gates:** `sh scripts/gates.sh` exits 0 with `gates: ok`, 1104 tests passed and 0 failed.
- **Call tests:** I ran `test/shared/call.test.ts` on its own, and all 11 tests pass.
- **Docs check:** `node scripts/check-docs.mjs` says `docs: ok (11 pages)`.
- **Orchestrator's check:** I read `.verify-evidence/orchestrator-check.txt`. All 19 flows passed, including `talk`, `responsive-talk` and `update`.
- **Screenshots:** I viewed seven, covering the asking, unanswered, refused, not-found, in-use and no-media-devices lines. Between them they show all five sizes and both themes, though not every line at every size. All were readable and nothing was cut off.
- **Diff:** I read all the source and test changes and scanned the added lines for escape hatches and comments.

## What I found
- **Logic, by reading:**
  - The microphone is still requested directly in the press on Call.
  - A late grant is switched off, and a late refusal changes nothing.
  - An old question answered during a new call only affects the old attempt.
- **Escape hatches:** none were added. `microphoneEnd` takes `unknown` and narrows it with `instanceof`.
- **Note 1, wrong claim:** both notes say a repeated deadline assignment was removed. Against `main` it was only moved. `main` sets the 10-second deadline once, after `setLocalDescription`, and the branch sets it once, before it. This has no practical effect.
- **Note 2, optional:** `docs/reference/configuration.md` lists the 30-minute and 2-minute call limits but not the 60-second wait. Nothing there is untrue, and the changelog and rationale both give it.

## What I could not check
- **My own break-it runs:** I wrote a script to run the real `liveCall.ts` against a faked browser, but saving it was refused twice, first through the shell and then with the file tool. I stopped there. It would have tried Mute during the question, a grant just before 60 seconds, a double press, an old question answered during a new call, and leaving the page.
- **A live server:** creating the temporary user and starting the app both needed an approval nobody could give.
- **Real prompts and devices:** no Safari, iPhone, Edge or Firefox was tried, and no real missing or busy microphone. The test page holds the question open and throws those errors. Only the refusal in the `talk` flow uses Chrome's own permission setting.
- **Slow microphones:** one that is already allowed but takes over half a second to open will show the line briefly. The build report says so too.

I started no server, and nothing listens on ports 7660 to 7669. The sandbox blocked listing processes, so the ports are my only evidence for that. I removed my scratch folder, and the working tree is clean.

"Prove It Works" is the principle that shaped this verdict: I list what I only read separately from what I ran.

CHECK done-check 1: PASS - In the orchestrator's Chrome run the line replaced "Connecting…" 526 ms after pressing Call.
CHECK done-check 2: PASS - In that run the line changed to "Connecting…" and the call went live, and with permission already given the line never appeared.
CHECK done-check 3: PASS - In that run the attempt ended after 60 seconds on a skipped clock with the "not allowed" line and the Call button, and a later grant was switched off.
CHECK done-check 4: PASS - In that run missing, refused and in-use microphones each showed their own line with what to do.
CHECK done-check 5: PASS - In that run a page without media devices said to open it in Chrome, Edge or Safari.
CHECK done-check 6: PASS - In that run Hang up worked while the question was open, and a later grant was switched off.
CHECK done-check 7: PASS - The responsive flow measured every line at six sizes in both themes with controls at least 44 by 44, and the seven screenshots I viewed agree.
CHECK done-check 8: PASS - The orchestrator's run of the full check on the final code ends with "19 flow(s) passed".
CHECK typing: PASS - The gates pass and the diff adds no any, no non-null assertion, no type assertion and no ts-ignore or ts-expect-error.
CHECK comments: PASS - The gates pass and my scan of the added lines found no comment.
CHECK subtract: PASS - The empty connecting deadline and its check are gone, and the refused-microphone browser check was moved instead of copied.
CHECK lean: PASS - The new wait uses the existing timer and the existing table of end lines, and I found no near-duplicate or dead code.
CHECK notes: PASS - Both notes describe the behaviour correctly, apart from calling one moved deadline assignment removed.
CHECK docs: PASS - The changelog and rationale match the code and no page became untrue, though the configuration page could also mention the 60-second wait.

DECIDED: Talk asks you to allow the microphone after half a second without an answer, so people who already allowed it normally never see that line.
DECIDED: Talk gives up after 60 seconds without an answer, says how to allow the microphone, and switches off a microphone that is allowed later.
DECIDED: Each microphone problem has its own line with what to do, and an unknown cause says that the microphone did not start instead of calling it blocked.

VERDICT: PASS+NOTES
