# LJA-34 documentation

## Changed
No page needed a change in this pass. Reread against `git diff main...HEAD`:
- `CHANGELOG.md`: already has the LJA-34 line under Unreleased, Fixed. It matches the code.
- `docs/explanation/rationale.md`: the builder's entry on the 60 s and half-second waits matches the code. The other Talk entries stay true.
- `docs/architecture.md`: no part, folder or rule changed.
- `docs/reference/configuration.md`: no new setting, and the 30 and 2 minute limits stand. The 60 s wait stays in the rationale only.
- `docs/runbook.md`: its Talk entry is about calls that do not connect, and stays true. The microphone lines say on screen what to do.
- `CLAUDE.md`: no change needed.

## Evidence
- 500 ms and 60 s: `QUESTION_LINE_AFTER_MS`, `ANSWER_WAIT_MS` and `tick` in `src/client/call/liveCall.ts`.
- A line for each cause: `CALL_END_LINES` and `microphoneEnd` in `src/shared/call.ts`.
- Browser with no microphone: the `navigator.mediaDevices` check in `startCall`.
- 10 s and 20 s limits in the runbook and rationale: `FIRST_ADDRESS_TIMEOUT_MS` and `START_TIMEOUT_MS` in `liveCall.ts`.
- `node scripts/check-docs.mjs`: `docs: ok (11 pages)`, exit 0.

## Not verified
- No browser was run here. Screen behaviour rests on the code and the build report.
- The rationale's claims about what browsers report rest on the ticket, not on a real Safari or iPhone.
- Commands in the unchanged pages were not rerun.
