# Verdict on LJA-32

**Goal:** a slow network connection must not delay or fail a Talk call. The change does this. With gathering held open, `main` gives the call up after 10 seconds. This branch sends its offer after 2 seconds and connects.

## What I ran
- **Gates:** `sh scripts/gates.sh` exits 0 with `gates: ok`. 1100 tests pass and none fail.
- **Docs check:** `node scripts/check-docs.mjs` exits 0.
- **Project check:** I could not run `drive.mjs all` here because it needs Chrome. I read the orchestrator's run instead: 18 flows passed, exit 0. It finished after the last code commit, and only documentation changed since.
- **My own runs:** I loaded the real `liveCall.ts` in Node with a scripted peer connection. It called the real server on port 7660, signed in, which passed offers to the repository's own stand-in on port 7661.

| Scenario (times from the start of gathering unless noted) | Result |
|---|---|
| Gathering complete at 100 ms | Offer at 108 ms (`main`: 107 ms) |
| Held open, addresses at 50, 1000 and 2600 ms | One offer at 2005 ms with the two addresses known by then, then Speaking |
| Same idea on `main` | No offer, ended as "unavailable" about 10 s after the press |
| First address at 4 s | One offer at 4002 ms, connects |
| First address at 9.5 s | Offer at 9506 ms, and the call survives the 10 s mark |
| Gathering completes with no address | No offer, ended as "unavailable" about 10 s after the press, microphone off |
| First address at 11 s, after the call ended | No offer |
| Hang up at 500 ms, or at 4 s with no address yet | Ends at once, microphone off, no offer afterwards |
| Microphone allowed 3 s late | The 2 s wait starts with gathering, so the call still connects |
| Call started again during the wait | Only the second call sends an offer |
| Page left during the wait | Ends, microphone off, no offer |

- An offer with no address got status 400 from the stand-in, and the app reported "unavailable". An offer with only `a=end-of-candidates` was also refused.
- There were no unhandled errors in any scenario.

## What I found
- **Defects:** none that a rerun proves.
- **Notes:** the design note and build report match the code. The report's timings match its saved full run, and its first saved run shows the new check failing before the fix.
- **Docs:** the runbook, the rationale and the changelog match the behaviour I saw. No other page mentions the old wait.
- **Limits:** no dependency, database, `package.json`, gate or CI file changed.

## What I could not check
- I did not see a real browser reach "Speaking" myself. That evidence is the orchestrator's log and the saved screenshot.
- No run used a real VPN, the real OpenAI service, Safari or an iPhone. The build report says the same.
- My first two ways of starting the test script were refused, so I ran it inline.
- The sandbox blocks `ps`. Instead I confirmed that nothing listens on ports 7660 to 7669. My script stopped its server and exited, my temp files are gone and the checkout is clean.

CHECK done-check 1: PASS - With gathering complete at 100 ms the offer left at 108 ms in my run, and 174 ms after the press in the orchestrator's browser run.
CHECK done-check 2: PASS - With gathering held open one offer left at 2005 ms with the addresses known by then, and the browser check reached "Speaking".
CHECK done-check 3: PASS - Nothing was sent without an address, the offer left within milliseconds of the first one, and ten seconds without any ended the call with the could-not-connect line and the microphone off.
CHECK done-check 4: PASS - The stand-in answered 400 to my offers without an `a=candidate` line, and the talk flow has a check that sends one and sees it refused.
CHECK done-check 5: PASS - Hanging up at 500 ms and at 4 s ended the call at once, and no offer left when addresses or completion came later.
CHECK done-check 6: PASS - The orchestrator's saved run of `drive.mjs all` on the final code shows 18 flows passed and exit 0, which I read because Chrome cannot start here.
CHECK typing: PASS - The diff adds no any, non-null assertion, type assertion or ts-ignore, and the type check in the gates passes.
CHECK comments: PASS - The diff adds no comment to TypeScript or JavaScript, and the gates pass.
CHECK subtract: PASS - `addressesGathered`, the `?? ""` fallback, the flow's own address assertion and the old ten-second check were removed or replaced.
CHECK lean: PASS - One function replaces the old wait, the existing deadline and hang-up guard are reused, and I found no near-duplicate or dead code.
CHECK notes: PASS - The design note and build report match the code, the saved check results and my own runs.
CHECK docs: PASS - The changelog, runbook and rationale state the 2-second wait and 10-second limit that I measured, and no other page mentions the old behaviour.

VERDICT: PASS
