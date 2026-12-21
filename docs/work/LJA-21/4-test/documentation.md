# LJA-21: documentation

## Changed

- No page edited. LJA-21's docs landed in `227a7ca`; the later merge of main
  (LJA-20, LJA-22) changed the code these pages describe, so each was reread
  against the merged branch rather than assumed still true.
- `docs/explanation/rationale.md`: the merge rewrote the "no stop hook" bullet
  under Talk, since LJA-20 is now present: pressing the mic calls
  `SpeechQueue.stopAll()`, matching `Talk.tsx`'s `startRecording`.
- `docs/architecture.md`: the Whisper diagram line and `whisper.ts` code-map
  entry still match `src/server/whisper.ts` and `app.ts`'s route.
- `docs/reference/configuration.md`: `WHISPER_URL` still matches
  `whisperUrl()` and `transcribeEnabled`'s `Boolean(whisperUrl())`.
- `CHANGELOG.md`: the LJA-21 line still matches shipped behaviour.
- `docs/README.md`, `docs/runbook.md`, `README.md`: left alone, same reason
  as the first pass.

## Evidence

- `git diff main...HEAD -- docs/architecture.md docs/explanation/rationale.md
  docs/reference/configuration.md CHANGELOG.md`.
- `src/server/whisper.ts`, `src/server/http/app.ts`, and `grep -n stopAll
  src/client/pages/Talk.tsx`, read directly.
- `node scripts/check-docs.mjs`, exits 0 (11 pages).

## Not verified

- The app was not run; every statement comes from code and page reading.
