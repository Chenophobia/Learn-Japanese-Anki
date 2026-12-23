# LJA-33 verdict

**Goal:** someone who comes back to a page left open gets the new version without reloading by hand, and no page shows "Loading…" for ever. I found no defect. My own runs reached the server but not a browser, so the browser evidence is the orchestrator's Chrome run.

## What I ran
- **Gates:** `sh scripts/gates.sh` ended `gates: ok`, with 1102 tests passed and 0 duplicates.
- **Server tests:** I ran `test/server/http/app.test.ts` separately and 47 of 47 passed. It sends real HTTP requests for three unknown `/api/` addresses, signed in and signed out.
- **Project check:** I read `.verify-evidence/orchestrator-check.txt`, which shows 19 flows passed and exit 0. It finished after the code commit `85f2a6a`, and only documentation changed after that.
- **Pictures:** I looked at the failed-load line at 390x844 and 1180x820 in the light theme. Both are clear and fit.
- **Reading:** I went through the diff, the ticket, the design note, the build report, the documentation note and the changed pages.

## What I found
Nothing here blocks the merge.

1. **Practice never updates in place while a card is dealt.** Coming back to an open `/practice` page keeps the old version until the next change of page. The ticket allows this, and the report and rationale say so.
2. **The end-of-call message can vanish.** If a new version was waiting during a call, the page reloads almost at once after the call. The report mentions the "Call ended" summary. From the code, the reason a call failed would go the same way.
3. **The version check has its own "came to the front" listeners beside those in `Shell.tsx`.** This is justified, because the Shell signal stays silent while an answer is shown or a rating is being sent.
4. **Small repeats remain.**
   - `comeToFront` in `update.mjs` is a tidier form of lines already written out in four other flows. It could move to `tools/verify/lib` and replace them.
   - The "Try again" button repeats the app's usual button styling.

The change adds no type assertion or other escape hatch.

## What I could not check
- **My own attempts to break the browser side did not run.** I wrote a script for rollbacks, bursts of events, two deploys during one wait, a server that is down, and 70 untouched seconds. The permission check refused it, and also refused starting a server by hand. I did not work around that.
- **"At most once a minute"** was watched for 5 seconds only. The code has no timer that starts a version check on an untouched page.
- **A slow version answer on the way to Practice** could miss the three seconds if the cards arrive first. The report says this too, and nobody has run it.
- **A real iPhone or Safari**, and a page restored from memory, were not tried.

I left no process running, nothing holds ports 7660 to 7669, and I changed no tracked file. I removed my temporary install. The test suite's own temp folders remain.

## Checklist
CHECK done-check 1: PASS - The orchestrator's Chrome run loaded the new version in about 50 ms, both on coming to the front and on changing page, at the right address.
CHECK done-check 2: PASS - The same run showed a connecting and live call, a shown answer, a rating on its way and a practice round each holding the reload until it was over or the page changed.
CHECK done-check 3: PASS - The same run counted exactly one reload for a difference that stayed, and the next version still loaded.
CHECK done-check 4: PASS - The same run showed no reload on the same version and no request in 5 untouched seconds, and the code has no timer that starts a version check.
CHECK done-check 5: PASS - I ran the server tests and unknown `/api/` addresses answered 404 JSON both signed in and signed out.
CHECK done-check 6: PASS - The orchestrator's run showed the line and a working "Try again" on all four pages for a 404, a web page, no network and a wrong answer, and 401 still led to login.
CHECK done-check 7: PASS - The same run measured a fit at all five sizes in both themes with a button of about 116 by 48 px, and I looked at two of the pictures.
CHECK done-check 8: PASS - The orchestrator's saved run of the whole check ends with 19 flows passed and exit 0 on this code.
CHECK typing: PASS - A search of the added lines and the lint gate found no any, non-null assertion, type assertion or ts-ignore.
CHECK comments: PASS - The no-comments gate passed and a search of the added lines found none.
CHECK subtract: PASS - Study's and Practice's own loading code, four "Loading…" paragraphs, four Practice setters and the server's chain of route checks were removed or merged.
CHECK lean: PASS - No app logic is duplicated and I found no dead code, with only a small test helper and the usual button styling repeated as noted above.
CHECK notes: PASS - The design note and build report match the code, including the limits they admit.
CHECK docs: PASS - The changelog and rationale match the code, and I found nothing in the README, architecture page or runbook that this change made untrue.

DECIDED: A page left open loads a new version by itself when you come back to it or change page, but never during a call, a rating, a shown answer or a practice round.
DECIDED: An open Practice page counts as a running round as soon as a card is dealt, so it updates when you leave it and not while you are on it.
DECIDED: A page that cannot load says so and offers "Try again" instead of showing "Loading…" for ever.

VERDICT: PASS+NOTES
