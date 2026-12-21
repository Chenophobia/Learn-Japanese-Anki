# LJA-20 design: Talk tab speaks its replies

## Found
LJA-19's `/talk` streams NDJSON deltas client-side (`Talk.tsx`), with a text-only
`talkConfigSchema`. Card audio already has a VOICEVOX client (`scripts/audio/voicevox.ts`:
`fetchAudioQuery`/`fetchSynthesis`/`fetchSpeakerName`/`probeEngine`), a single shared
`<audio>` singleton (`client/audio/player.ts`), a remembered sound toggle
(`autoplay-preference.ts` + `useAutoPlaySound` + `AutoPlayToggle`), and `VoiceCredit`/
`PlaySoundButton` components. `app.ts` already has the NDJSON route pattern, `rejectCrossOrigin`,
`requireUser`.

## Shapes considered
- Sentence splitting: regex-per-render vs. a stateful incremental scanner. Chose a scanner
  that tracks quote-bracket depth (「」『』) and only treats 。！？!?/newline as a boundary at
  depth 0 — this is exactly what keeps `「そうですか。」と言いました` as one unit.
- Where the VOICEVOX HTTP client lives: duplicate it into `src/server/`, or move it there and
  have the build script (which already imports `src/server/seed`) import it back. Moved it,
  since the engine client is now also a runtime dependency, not just a build tool.
- Audio playback: a second `<audio>` element and queue vs. extending the existing singleton.
  Extended `play()` with an optional `onEnded` callback; a small queue module drives it.
- Config transport: a new `/api/talk/speech-config` vs. extending `/api/talk/config`. Extended
  it (`speechEnabled`, `voice`), one round trip, reuses `VoiceCredit`'s existing falsy check.

## Chosen
- `src/shared/talk.ts`: `createSentenceSplitter()` (push/peek/flush), `TALK_SPEECH_MAX_CHARS`,
  `talkSpeechRequestSchema`, extended `talkConfigSchema`.
- `src/server/voicevox.ts` (moved from `scripts/audio/`): engine HTTP client.
- `src/server/talk.ts`: `speechEnabled`, `talkVoiceName` (cached), `synthesizeSentence` (speed
  0.9, prePhonemeLength 0.3, no retry, returns `null` on any engine failure).
- `app.ts`: `POST /api/talk/speech` (auth, origin, 200-char cap, proxies the WAV bytes), extended
  `/api/talk/config`.
- `Talk.tsx`: reuses `useAutoPlaySound`/`AutoPlayToggle`; a per-reply sentence queue enqueues as
  deltas complete a sentence (and on stream end/no closing mark); marks the playing sentence by
  turn id + index (a turn's id is allocated before streaming starts, not at commit, so the mark
  survives the partial→committed swap); `PlaySoundButton` beside each partner line replays it.

## Files touched
`src/shared/talk.ts`, `src/server/voicevox.ts` (new, moved), `scripts/audio/generate.ts`,
`scripts/audio.ts`, `src/server/talk.ts`, `src/server/http/app.ts`, `src/client/pages/Talk.tsx`,
`src/client/audio/player.ts`, `test/shared/talk.test.ts`, `test/server/talk.test.ts`,
`test/server/voicevox.test.ts` (moved), `test/server/http/talk.test.ts`,
`test/support/stand-in-voicevox.ts` (new), `tools/verify/flows/talk.mjs`,
`tools/verify/lib/stand-in-voicevox.mjs` (new).

## Removed or simplified
Deleted `scripts/audio/voicevox.ts` and its test outright rather than keeping a second copy;
`generate.ts`/`audio.ts` now import the one copy in `src/server/`. `Talk.tsx`'s sound toggle and
voice credit are the exact Study/Practice components, not new ones — no parallel toggle or
credit line was added.

## Risks
Sentence-boundary edge cases (nested quotes, no closing mark) are the main correctness risk;
covered directly in `test/shared/talk.test.ts`. The engine is called once per sentence per
reply turn — a chatty reply means several engine round trips; acceptable at N4 reply length (one
or two sentences). Browser audio-element behavior cannot be checked inside this sandbox; the
verify flow is written but runs outside it.
