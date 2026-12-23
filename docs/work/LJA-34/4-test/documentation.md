# LJA-34 documentation

## Changed
Second pass, after the card fix. Reread against `git diff main...HEAD`.
- `CHANGELOG.md`: the LJA-34 line now also says a two-line meaning stays inside the card on a 320px-wide phone.
- `docs/explanation/rationale.md`: `compact` is no longer used only in `Practice.tsx`, so that file name is removed. The builder's new entries stay.
- `docs/architecture.md`: unchanged. No part, folder or rule changed.
- `docs/reference/configuration.md`: unchanged. No new setting, and the 30 and 2 minute call limits stand.
- `docs/runbook.md`: unchanged. Its Talk entry about calls that do not connect stays true, and the microphone lines say on screen what to do.
- `CLAUDE.md`: no change needed.

## Evidence
- 500 ms and 60 s: `QUESTION_LINE_AFTER_MS`, `ANSWER_WAIT_MS` and `tick` in `src/client/call/liveCall.ts`.
- A line for each cause: `CALL_END_LINES` and `microphoneEnd` in `src/shared/call.ts`, and `startCall` for no `navigator.mediaDevices`.
- Card fix: `compact:p-2` and `compact:space-y-0` in `src/client/components/StudyCard.tsx`; `compact` is defined in `src/client/app.css`.
- Two-line meaning at 320px: `checkEveryPracticeCard` in `tools/verify/flows/responsive-cards.mjs`; `.verify-evidence/orchestrator-check.txt` ends `drive: 19 flow(s) passed`.
- `compact` users: `grep -rn compact src/client`.
- `node scripts/check-docs.mjs`: `docs: ok (11 pages)`, exit 0.

## Not verified
- No browser was run here. Screen behaviour rests on the code, the flows and the build report.
- The rationale's "15px" and the Mac against Linux line wrap come from the builder's measurements.
- The rationale's claims about what browsers report rest on the ticket, not on a real Safari or iPhone.
- The card fix is checked at 320x568 on Practice only, not on Study or a phone held sideways with a two-line meaning.
- Commands in the unchanged pages were not rerun.
