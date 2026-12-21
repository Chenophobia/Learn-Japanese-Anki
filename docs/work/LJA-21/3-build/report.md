# LJA-21: Talk tab speaks to the partner — build report

## What changed
- `src/server/whisper.ts` (new): `whisperUrl()` (env, no default), `MAX_CLIP_BYTES` (2 MB),
  `transcribe()` — builds the one multipart request to whisper-server's `/inference`
  (`language=ja`, `response_format=json`, `file`), parses its JSON with a `zod/mini` schema
  after `const raw: unknown = await res.json()`, trims the text.
- `src/server/http/app.ts`: extracted `readBodyBytes(req, maxBytes)` out of `readJsonBody` so the
  413 path reuses the same size-capped reader; new `POST /api/talk/transcribe` (403 origin → 401
  auth → 404 if `WHISPER_URL` unset → 413 over 2 MB → 502 on whisper failure/unreachable → 200
  `{ text }`); `handleTalkConfig` gains `transcribeEnabled`.
- `src/shared/talk.ts`: `talkTranscribeResponseSchema`; `talkConfigSchema` gains
  `transcribeEnabled`.
- `src/client/pages/Talk.tsx`: hold-to-record mic button (mouse/touch via Pointer Events, Space
  when the text box is unfocused), a `MicState` union (`idle | recording | transcribing`) instead
  of scattered booleans, lazy `getUserMedia` only on first press, <0.4s clips discarded with no
  request, 30s auto-stop, mic/Send/input disabled while busy, the transcribed line fed through the
  same `appendUserLine` path a typed line uses.
- Tests: `test/support/stand-in-whisper.ts` (new); `test/server/http/talk.test.ts` gains a
  `POST /api/talk/transcribe` describe block covering success (language/format/file asserted),
  >2 MB → 413 with nothing forwarded, `WHISPER_URL` unset → 404, whisper error/unreachable → 502,
  signed-out → 401, cross-origin → 403; config tests updated for the new field.
- Verify: `tools/verify/lib/stand-in-whisper.mjs` (new, fixed reply with a short delay so
  "Listening…" is observable); `tools/verify/lib/harness.mjs` gains a pure-Node WAV encoder (no
  dependency) writing a fixture into the per-run `userDataDir` and the fake-audio Chrome flags;
  `tools/verify/flows/talk.mjs` gains `assertVoiceFlow` (real CDP mouse press/hold/release on the
  mic, live indicator, listening state, transcribed line, partner reply) and `assertMicRefused`
  (`Browser.setPermission` denied on a fresh tab, one-line error, typing still works).
- `docs/explanation/rationale.md`: two bullets under the existing `## Talk` section (raw-bytes
  design choice; no LJA-20 hook, since speech playback isn't merged).

## Removed or simplified
`readJsonBody`'s accumulate-with-cap loop is now `readBodyBytes`, shared by the 8KB JSON path and
the new 2MB clip path instead of a second copy. No LJA-20 "stop playing speech" hook was added —
nothing exists yet to stop.

## How this was proved
- `npm run gates` (typecheck, biome, no-comments, external-data-unknown, knip, jscpd, 1098 tests)
  — exits 0, run independently by the lead after the implementing subagent reported the same.
- `npm run build` — client builds clean.
- `npm run docs` — the rationale.md addition still passes the documentation-standard check.
- Both runs confirm: no real Whisper server was called and no real speech was recognised anywhere
  — server tests and the verify flow both use stand-in HTTP servers.

## Gate failures
None on the lead's independent run. The implementing subagent reported hitting and fixing
failures internally before handing off (not re-litigated here since the final diff is green).

## What was not verified
- The browser verify flow (`node tools/verify/drive.mjs talk`) was not run — this sandbox cannot
  start headless Chrome. `talk.mjs` and the harness changes are written and reviewed but untested
  here; the orchestrator's post-run check (`.verify-evidence/orchestrator-check.txt`) is the first
  real pass.
- `Browser.setPermission`'s `audioCapture` denial is expected to outrank
  `--use-fake-ui-for-media-stream`'s auto-accept for the one refused-tab test, but this could only
  be confirmed by actually running Chrome, which this sandbox cannot do.
