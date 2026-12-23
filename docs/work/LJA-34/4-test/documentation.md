# LJA-34 documentation

## Changed
- `CHANGELOG.md`: one line under Unreleased, Fixed. A user sees new lines on the Talk page.
- `docs/explanation/rationale.md`: not edited here. The builder's 60 s and half-second entry matches the code.
- `docs/architecture.md`: unchanged. No part, folder or rule changed.
- `docs/reference/configuration.md`: unchanged. No new setting, and the 30 and 2 minute limits stand.
- `docs/runbook.md`: unchanged. Its Talk entry is about calls that do not connect, and stays true.
  The microphone lines say on screen what to do.
- `CLAUDE.md`: no change needed.

## Evidence
- Question line after 500 ms, give-up after 60 s: `QUESTION_LINE_AFTER_MS`, `ANSWER_WAIT_MS` and `tick` in `src/client/call/liveCall.ts`.
- Line per cause: `CALL_END_LINES` and `microphoneEnd` in `src/shared/call.ts`.
- Browser with no microphone: the `navigator.mediaDevices` check in `startCall`.
- Old behaviour, waiting on "Connecting…": the ticket's Known section and `git diff main...HEAD`.
- `node scripts/check-docs.mjs`: `docs: ok (11 pages)`, exit 0.

## Not verified
- No browser was run here. The screen behaviour rests on the code and the build report.
- The rationale's claims about what browsers report rest on the ticket, not on a real Safari or iPhone.
- Commands in the unchanged pages were not rerun.
