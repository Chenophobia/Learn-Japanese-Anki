# LJA-21: Talk tab speaks to the partner — design

## Found
`app.ts` dispatches POST routes by if-chain; `requireTalkUser` already gates Talk on origin+auth.
No multipart or binary-body handling exists anywhere; `readJsonBody` caps JSON bodies at 8192
bytes and throws `"body too large"`. No `WHISPER_URL`/mic/`MediaRecorder` code exists yet, and
LJA-20 (speech playback) is not merged, so "stop any speech playing" has nothing to call today.
Node 24 (`engines.node >=24`) ships global `fetch`/`FormData`/`Blob`, enough to build the outgoing
multipart request to whisper-server with no new dependency. `talk.ts`'s `talkEnabled()` is the
exact "read env, no default" idiom `whisperUrl()` should copy.

## Shapes considered
- **Client sends multipart to our server** vs. **client sends raw bytes with the blob's own
  content-type; our server builds the one multipart request whisper-server needs.** Chose the
  second: it needs no inbound multipart parser (nothing to add, nothing to get wrong), and still
  "passes the clip on untouched with its content type" to whisper-server as the ticket requires.
- **Scattered recording booleans** vs. **one `MicState` union** (`idle | recording | transcribing`)
  on `Talk.tsx`. Chose the union: holding/releasing, the 30s auto-stop, and disabling Send/mic
  during transcription all branch on one value instead of three.
- **A new one-line-message component** vs. **reusing the existing `error` state** for "no mic",
  "permission refused", "didn't catch that", and "voice service down". Chose reuse: it is already
  a one-line, dismiss-on-retry region; "didn't catch that" just skips setting `pending` so no
  Retry button shows.
- **Pointer events** (`pointerdown`/`up`/`leave`/`cancel`) vs. separate mouse+touch handlers for
  hold-to-record. Chose Pointer Events: one handler family covers mouse and touch, which the
  ticket requires both of.

## Files touched
- `src/server/whisper.ts` (new): `whisperUrl()`, `MAX_CLIP_BYTES`, `transcribe()` (builds the
  outgoing `FormData`, calls `/inference`, trims the result).
- `src/server/http/app.ts`: extract `readBodyBytes(req, max)` out of `readJsonBody` (so the new
  413 path reuses the same size-capped reader instead of a second copy); add
  `handleTalkTranscribe` + route; `handleTalkConfig` gains `transcribeEnabled`.
- `src/shared/talk.ts`: `talkTranscribeResponseSchema`, `talkConfigSchema` gains
  `transcribeEnabled`.
- `src/client/pages/Talk.tsx`: mic button, `MicState`, getUserMedia/MediaRecorder wiring, Space
  key (text box unfocused), 30s auto-stop, <0.4s discard.
- Tests: `test/support/stand-in-whisper.ts` (new, modeled on `stand-in-claude.ts`); transcribe
  tests added to `test/server/http/talk.test.ts`.
- Verify: `tools/verify/lib/stand-in-whisper.mjs` (new); `tools/verify/lib/harness.mjs` gains the
  fake-audio Chrome flags and a generated silent-WAV fixture inside the per-run `userDataDir` (so
  cleanup is already handled); `tools/verify/flows/talk.mjs` gains the mic + permission-refused
  steps.

## Removed or simplified
`readJsonBody`'s chunk-accumulate-with-cap loop is extracted into `readBodyBytes`, reused by both
the existing JSON path (8192 bytes) and the new clip path (2MB) instead of a second copy.
No LJA-20 hook is added for "stop any speech playing": nothing exists to stop yet, and the ticket
itself says "when present" — adding a speculative interface for an unmerged feature would be
unused code today.

## Risks
- Headless Chrome cannot run in this sandbox; `talk.mjs` and the harness changes are written and
  reviewed but not executed here — the orchestrator's post-run check is the first real pass.
- `Browser.setPermission` must outrank `--use-fake-ui-for-media-stream`'s auto-accept for the
  refused-permission case; unverified until that orchestrator run.
