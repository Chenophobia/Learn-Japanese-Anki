# LJA-20 build report: Talk tab speaks its replies

## What changed
Server + shared (commit f83fb02): moved `scripts/audio/voicevox.ts` to `src/server/voicevox.ts`
(now a runtime dep, not just a build tool) and updated `scripts/audio/generate.ts`; added
`speechEnabled`/`talkVoiceName` (cached, no cache on failure)/`synthesizeSentence` (speed 0.9,
pre-phoneme 0.3, `null` on any engine error, never retries) to `src/server/talk.ts`; extended
`/api/talk/config` with `speechEnabled`/`voice`; added `POST /api/talk/speech` (403/401/400/503/502
in that order, 200 proxies raw WAV bytes, no encoder). Shared/client (commit c0372b3):
`createSentenceSplitter`/`splitCompleteText` in `src/shared/talk.ts` (bracket-depth-aware, keeps
`「そうですか。」と言いました` as one unit); `player.ts` gained an optional `onEnded` on `play()`;
a new `talkSpeech.ts` serial speech queue; `Talk.tsx` reuses `useAutoPlaySound`/`AutoPlayToggle`,
`PlaySoundButton`, `VoiceCredit`; a turn's id is allocated before streaming so the "speaking"
mark survives the partial-to-committed swap; a verify stand-in VOICEVOX engine and flow coverage.

## Removed or simplified
Deleted `scripts/audio/voicevox.ts` and its test outright rather than keeping a duplicate client;
the sound toggle, replay button and voice credit are the exact Study/Practice components, not
new ones.

## Bugs found and fixed while reviewing the two agents' work
1. `talkSpeech.ts` nulled its abort controller right after the fetch resolved, before
   `response.blob()` — a Stop click during blob download could not cancel that sentence, so it
   would start playing after Stop. Fixed by keeping the controller live (in a `finally`) for the
   whole `speak()` call.
2. `stand-in-voicevox.mjs` referenced an undeclared `path` instead of `parsed.pathname` — every
   request to the stand-in engine would throw, hanging the verify flow. Fixed.

## Proof
`npm run gates` is green (typecheck, lint+format, no-comments, external-data, knip, jscpd, all
1112 tests). `npm run build` compiles the client. Beyond the unit/integration tests, I drove the
real server (`node --experimental-strip-types src/server/main.ts`) against the fixed stand-in
VOICEVOX engine over plain HTTP: login, `GET /api/talk/config` (`speechEnabled: true, voice:
"Verify Voice"`), `POST /api/talk/speech` (200, `audio/wav`, 4044 bytes), 400 over 200 chars, 401
signed out, 403 cross-origin — all as specified.

## Could not verify
The verify flow (`tools/verify/flows/talk.mjs`) needs headless Chrome, which this sandbox refuses
to start; it was reviewed but not executed here. The orchestrator must run
`node tools/verify/drive.mjs all` outside the sandbox. No real VOICEVOX engine was contacted and
no audio was played out loud anywhere in this work.

## For the docs writer
`/talk` now has a sound on/off button (the same remembered Study/Practice choice), a
`Voice: VOICEVOX — <name>` credit while a voice is in use, a speaker button beside each partner
line to replay it, and sentence-by-sentence speech with the currently spoken sentence highlighted
as the reply streams in. All of this appears only when the server has `VOICEVOX_URL` set; unset,
`/talk` behaves exactly as in LJA-19.
