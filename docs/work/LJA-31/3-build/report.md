# LJA-31 build report

## Changed and why
- The offer is sent after address gathering completes; after 10 seconds the call ends as unreachable.
- All six no-credit codes show the no-credit line; the `insufficient_quota` type still does too.
- Partner instructions gained the Backchannel, Interruption and Delegation headings. Studied words now
  sit before them. The Backchannel sentence is my own wording; the ticket gave none.
- `session.closed` with `content` shows "The call service stopped the call." (before: "The connection was lost.").
- A message that is not JSON is ignored.

## Removed or simplified
`createOffer()` and the `offer` variable; `offeredAt` (one `deadline` now); the no-words early return.

## Proof
- Before the fix: 9 new or updated tests failed, and the `talk` check failed with "the offer arrived without an address".
- `npm run gates`: `gates: ok`, 1100 tests, 0 failures. `npm run docs`: ok.
- `talk`: "LJA-31 1: the offer that reached the service held 24 address(es)", PASS.
- Full check: `drive: 18 flow(s) passed` (`.verify-evidence/check-result-3.txt`).
- Screens: after `talk-stopped-by-service.png`; the old line looks as in `talk-lost.png`.

## Gate failures
Biome rejected `[^]` in a new test regex (2 errors), then its formatting. Used `[\s\S]` and ran the formatter.
The shell refused the ticket's wait line (`$(...)`); I wrote the request file and waited on the numbered result.

## For the documentation writer (done-check 6 is NOT done yet)
- Say that a call ends after 30 minutes, or after 2 minutes in which nobody speaks. No page says so today.
- A call can also end with "The call service stopped the call."
- A call that cannot gather its network addresses in 10 seconds shows "could not connect".
- "No credit" now also covers a reached spend or usage limit (runbook, "A Talk call that does not connect").

## Not verified
- No real call to OpenAI: only the stand-in. Whether the partner obeys the new policies is untested.
- Not tried on an iPhone or Safari, including `setLocalDescription()` with no argument.
- Slow gathering was faked by overriding `iceGatheringState` in the page.
