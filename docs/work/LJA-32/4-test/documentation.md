# LJA-32 documentation

## Changed

- `CHANGELOG.md`: one line under Unreleased, Fixed. A user no longer waits for a slow connection when a call starts.
- `docs/runbook.md`, "A Talk call that does not connect": a call now fails after 10 seconds only with no address at all.
- `docs/explanation/rationale.md`: not edited here. The build already rewrote the gathering line, and it matches the code.
- `docs/architecture.md`: not edited. The change adds, moves and renames no part that the page names.
- No new page: the change adds no task and no setting. `CLAUDE.md` needs no change.

## Evidence

- 2 second wait, first address, 10 second limit: `src/client/call/liveCall.ts` (`offerToSend`, `connect`, `tick`).
- "Could not connect" line: `src/shared/call.ts`, `unavailable`.
- No `talk:` log line without an address: `connect` sends no request before `offerToSend` returns an offer.
- Behaviour on the running app: `.verify-evidence/orchestrator-check.txt` holds `[talk] PASS` and the LJA-32 lines.
  I read that file and did not run the browser check.
- `node scripts/check-docs.mjs`: exits 0.

## Not verified

- No real VPN or slow interface. The browser check fakes the open gathering and the missing addresses.
- No call to the real OpenAI service with an offer sent before gathering ended.
- Safari and iPhone were not run.
