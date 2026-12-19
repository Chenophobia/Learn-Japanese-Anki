# LJA-6 report

## What changed (original pass, summarized)
Shared `recordingText`/`recordingUrl`; server Range→206/Content-Range + `.m4a` content
type/immutable cache + 404 for missing `/audio/*`; empty `static/audio/manifest.json`
(for LJA-7); `src/client/audio/` singleton `<audio>` + manifest fetch + `useCardAudio` +
autoplay preference; tap-to-flip, `ReadingLine`, `PlaySoundButton`, `AutoPlayToggle`,
`VoiceCredit` wired into Study; `tools/verify/flows/card-audio.mjs`; feature-inventory
entry. Two browser bugs were found and fixed earlier: the shared `<audio>` wasn't
attached to the DOM, and the flow's clicks/keys weren't real user gestures (Chrome's
autoplay gate refused `play()`). Both already on this branch; see prior commits.

## This pass: closing the replay-check gap
The ticket's "Known" section flagged that the flow's replay checks (the "Play sound"
button and R) only proved `audio.paused === false`, already true before the click
whenever the first play was still running — a no-op press could pass.

Fix, `tools/verify/flows/card-audio.mjs` only: `player.ts`'s `play()` always sets
`el.currentTime = 0` before `.play()`, firing a `seeked` DOM event every call regardless
of prior paused state. Added `installReplayCounter`/`replayCount` (one `seeked`
listener on the shared `<audio>`) and `assertReplayed` (captures the count, triggers the
action, waits for a strict increase), applied to the reveal, the button, R, and the
autoplay-off button check.

## How I proved it
- `npm run gates` green (238 tests) — unchanged, this pass touches no `src/`/`test/`.
- `node --check tools/verify/flows/card-audio.mjs` — syntax/imports valid.
- Re-read done-check lines 1–11 against current `src/` — all still hold.
- No headless Chrome in the sandbox, so I couldn't run the flow. A prior real-Chrome
  run passed (`.verify-evidence/card-audio.log`) under the old, weaker check — this
  pass stays unverified live until the orchestrator's next run.

## What I could not verify
- Nobody heard a real voice; real recordings don't exist yet (LJA-7).
- Playing on an iPhone was not checked; the strengthened replay check hasn't run
  against real Chrome by me.
- "Beside the reading text" for grammar is a judgment call; flip ignoring
  `prefers-reduced-motion` is pre-existing. Both left as found.
Playbook: Bug fix.
