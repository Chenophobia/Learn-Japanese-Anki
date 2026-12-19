# LJA-6 design

## Found (original pass)
Study.tsx owns `revealed` state and one keydown listener; reveal had two triggers
(Space, "Show answer") and needed a third (tap). Kanji's `example_word` and grammar's
`example` carry English/reading in `(...)` — Japanese-only text is before the first `(`.
No localStorage existed yet; autoplay preference has no SSR concern, so it's the
simplest fit. `static/` is Vite's `publicDir`, already served as `clientDir` — audio
under `static/audio/` reaches `/audio/*` with no Dockerfile change. `static.ts` had no
Range support and let a missing asset fall through to the SPA shell.

## Shapes considered (original pass)
- New `AppConfig.audioDir` + env var: rejected, needs a Dockerfile COPY (forbidden).
- Autoplay as a `useEffect` on `[revealed, cardId]`: rejected, risks replay on toggle;
  an imperative `reveal()` from all trigger sites is simpler and exact.
- Chosen: small presentational components plus a non-React singleton `<audio>` module
  under `src/client/audio/`, shared by Study and the future Practice page.

## Files touched (original pass)
`src/shared/card-audio.ts`, `src/server/http/{static,app}.ts`, `static/audio/manifest.json`,
`src/client/audio/*`, `src/client/components/{PlaySoundButton,AutoPlayToggle,VoiceCredit,
ReadingLine}.tsx`, `Study.tsx`, `StudyCard.tsx`, `tools/verify/flows/card-audio.mjs`.

## Risks (original pass)
- "Beside the reading text" has no literal field for grammar backs; placed beside the
  meaning line there, a judgment call noted in the report.
- Flip rotation ignores `prefers-reduced-motion` (pre-existing) — left unchanged.

## Re-opened: closing the replay-check gap
The orchestrator's prior pass flagged that the flow's replay checks (the "Play sound"
button and R) only asserted `audio.paused === false` after the trigger — true before the
trigger too whenever the initial reveal's recording was still playing, so a no-op click
could pass. `player.ts`'s `play()` unconditionally sets `el.currentTime = 0` before
`.play()`, which fires a `seeked` event every call regardless of prior paused state —
exactly the "position returned to the start" signal the ticket asks for. Fix: install
one `seeked` listener on the shared `<audio>` element once the first preload is
confirmed, and assert the counter strictly increases around each trigger (initial
reveal, the button, R, and the autoplay-off button check). Only
`tools/verify/flows/card-audio.mjs` changed; no product code.
