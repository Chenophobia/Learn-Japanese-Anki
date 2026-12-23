# Verdict on LJA-31: the call in Talk meets the real voice service

I found no defect. All seven done-checks hold against the stand-in. **My attempts to break it were narrower than you asked for**, because the permission checks refused my larger probe scripts.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0 with `gates: ok`, 1100 tests and 0 failures. `npm run docs` reported `docs: ok (11 pages)`.
- **Call tests by name:** 33 of 33 passed. They send real HTTP requests through the app's request handler to a stand-in service.
- **Project check:** I read the orchestrator's browser run, which reported `18 flow(s) passed`, exit 0. Only documentation and notes changed after the code commit `f67cbad`.
- **The check can fail:** in `check-result-1.txt`, `talk` fails with "the offer arrived without an address".
- **My own inputs, called directly on the changed functions:**
  - `parseCallEvent` returned null for an empty string, `null`, `[]`, `42`, plain text and HTML.
  - `meansNoCredit` rejected `constructor` and `rate_limit_exceeded`. It accepted two of the new codes with no type given.
  - `callInstructions` with 5000 words came to 16,377 bytes, under the 16,384 limit, and still ended with the delegation rule.
- **Screenshots:** the stopped-by-service and no-credit screens each show their own line.

## What I found
- **Code:** the diff adds no `any`, `!`, type assertion, suppression or comment. The gate files, `package.json`, `drizzle/` and `deploy/` are untouched.
- **Notes:** the design note and build report match the code. The report says plainly that the Backchannel sentence is the builder's own wording.
- **Documentation:** the changed pages match the code, including the 30 and 2 minute limits and the runbook's advice for a call that leaves no log line.
- **Similar code:** `addressesGathered` resembles a wait in `tools/verify/lib/stand-in-openai.mjs`. That one is sent into a separate test page as text, so sharing it would not simplify anything.

## What I could not check
- **My own browser runs:** Chrome cannot start here, so done-checks 1, 4 and 5 rest on the orchestrator's run.
- **Two larger probes:** one drove `liveCall.ts` with a scripted connection, the other drove the full server on port 7660. Both were refused, and I did not work around that. These cases are therefore read in the code, not run:
  - addresses that finish gathering after the call has ended
  - a hang-up during gathering
  - a `content` close before the call is live
- **The real service:** nobody has made a real call. Whether it connects, and whether the partner really stops when interrupted, is unproven.
- **iPhone and Safari:** not tried. Slow gathering was faked in the page.
- **Leftover processes:** I started no server, and nothing listens on ports 7660 to 7669. The sandbox blocked the full process list. The working tree is clean.

**Principle used:** Prove It Works. It is why refused or unrun cases are listed as unchecked, not counted as passes.

CHECK done-check 1: PASS - The orchestrator's browser run shows 24 addresses in the offer, and a call stuck gathering past ten seconds ends with the could-not-connect line and the microphone off.
CHECK done-check 2: PASS - My test run got the no-credit answer for all six codes with an unrelated type and not for a plain 429, and the browser run showed the line for one of the new codes.
CHECK done-check 3: PASS - The instructions I printed hold the three headings with the required rules under them, and every earlier sentence is still there.
CHECK done-check 4: PASS - The browser run and its screenshot show "The call service stopped the call." after a close with the reason content.
CHECK done-check 5: PASS - The browser run saw no page error and the call continuing after a non-JSON message, and my own malformed inputs were ignored by the parser.
CHECK done-check 6: PASS - `docs/reference/configuration.md` states the 30 minute and 2 minute limits, which match the constants in `src/shared/call.ts`.
CHECK done-check 7: PASS - The orchestrator's saved run of `node tools/verify/drive.mjs all` ends with 18 flows passed and exit 0.
CHECK typing: PASS - The gates are green and the diff adds no any, non-null assertion, type assertion or suppression.
CHECK comments: PASS - The diff adds no comment to TypeScript or JavaScript, and the no-comments gate passes.
CHECK subtract: PASS - The separate `createOffer` step, the `offeredAt` arithmetic and the early return for no words were removed or merged into simpler code.
CHECK lean: PASS - The new gathering limit reuses the existing timer and the single `end` path, and I found no dead code or avoidable near-duplicate.
CHECK notes: PASS - The design note and build report match the code and openly list what was not verified.
CHECK docs: PASS - The changed pages match the code, the docs check passes, and I found no page this change made untrue.

VERDICT: PASS+NOTES
