# LJA-36 report

## What changed and why
- The server counts requests, slow answers, pages, page time and browser faults in memory, and shows them on `METRICS_PORT` only.
- A signed-in browser tells `POST /api/numbers` which page showed and how long it took, or that an uncaught fault happened.

## Removed or simplified
- The POST if-chain in `app.ts` is now a route table like the GET one.

## For the documentation writer
- New setting `METRICS_PORT`: serves `GET /metrics` on that port, on `HOST` or 127.0.0.1 when `HOST` is unset. Without it nothing listens.
- New setting `APP_VERSION`: the `version` label, `unknown` without it.

## How it was proved
- `npm run gates` exited 0 with 1110 tests passing, run by the coding helper.
- After that run, one line in the new test and the sign-in step of the new flow changed. The new test file (6 of 6), tsc, biome, no-comments, knip and jscpd passed again.
- Browser flow `numbers` passed outside the sandbox. `/metrics` before and after: `.verify-evidence/numbers-before.txt`, `numbers-after.txt`.

## Gate and check failures
- The first `numbers` flow run failed: its sign-in left out `remember`, which the login API requires. The flow now sends it and checks the status.
- The unit test's wrong sign-in had the same gap, so it tested a malformed request. Fixed.
- The coding helper ran all gates, tests included, which is wider than "only the tests of what you changed".

## Not verified
- The container: `APP_VERSION`, `METRICS_PORT` and the port mapping are set up beside this ticket.
- Achentic reading and sending on the numbers.
- A real phone or tablet, a real voice call, and the other browser flows (the orchestrator runs them).
- Page times in the flow are about 0.03 s on this machine's loopback. They say nothing about speed over a network.

## Checklist
1. `src/server/numbers.ts` (every series starts at 0) and `src/server/http/metrics.ts` (own port only); test "shows every name and label, each 0 before first use" and "listens nowhere without the setting".
2. The `finish` count in `requestListener`, `src/server/http/app.ts`; tests "counts opened pages, an answered card and a wrong sign-in" and "counts a fault in the server as failed".
3. `POST /api/numbers`, `src/shared/numbers.ts`, `src/client/shell/numbers.ts`; tests for refusals and good messages, and flow `tools/verify/flows/numbers.mjs`.
4. Failed sends are swallowed and a failed metrics listen is only logged; the flow blocks `/api/numbers` and loads Stats and Study. The orchestrator's full check covers the rest.

## Beyond the checklist
- Route table for POSTs, three bullets in `docs/explanation/rationale.md`, and the flow file.
- The browser's own message is not counted in `app_requests_total`, so a refused message changes no count at all.
