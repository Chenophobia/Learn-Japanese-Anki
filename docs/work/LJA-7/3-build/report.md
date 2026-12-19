# LJA-7 build report: VOICEVOX recording generator

## What changed and why
Added `scripts/audio.ts` (already referenced by `package.json`'s `audio` script) plus
`scripts/audio/{kana,hash,cards,overrides,voicevox,encode,generate,review}.ts` and
`scripts/audio-overrides.json`. Together they read every card from `curriculum`
(`src/server/seed/index.ts`), ask VOICEVOX for each distinct `recordingText`, hash
`(text sent, speaker, speedScale, prePhonemeLength)` into a stable filename, write one `.m4a`
per distinct text plus `static/audio/manifest.json` (the `AudioManifest` shape from LJA-6) and
an un-committed `audio-review.csv`, and support `--sample` into a separate `audio-samples/`
folder. `.gitignore` gained `/audio-samples/` and `/audio-review.csv`.

Kana matching (`scripts/audio/kana.ts`) folds katakana→hiragana, strips VOICEVOX's accent/pause
marks, and collapses `ー` and the `おう`/`えい` long-vowel spelling alternates into whichever
mora they extend, so a vocab card's reading can be compared against the engine's own `kana`
(done-check #4) without a full G2P reimplementation. This is intentionally imperfect for the
genuinely ambiguous え-row cases — that gap is exactly what the overrides file and the per-run
review sheet exist to catch, per the ticket's own "Known" section.

Everything side-effecting (the VOICEVOX HTTP calls, the ffmpeg encode, the ffmpeg-presence probe)
is a plain function; `generateAudio`/`generateSamples` take all of it as injected `deps`, so tests
never shell out to real ffmpeg or hit a real engine.

## How I proved it
`npm run gates` is green: typecheck, biome, no-comments, knip, jscpd, and 255 tests (all passing,
0 failed) including the new suites. `test/scripts/audio/generate.test.ts` starts a real local
`node:http` server shaped like VOICEVOX (`/speakers`, `/audio_query`, `/synthesis`) — same pattern
as `test/server/http/serve.ts` — with a stand-in encoder (`Buffer.from("m4a:" + wav.length)`,
never real ffmpeg) and covers: one file per distinct text plus manifest + review sheet (#1); the
manifest's voice name comes from the fake engine's `/speakers`, not a literal (#2); a vocab card
whose fake kana matches its reading needs no fallback, one that doesn't triggers the
reading-requery and is marked `fallback` in the review row (#4, both branches); an override
redirects the text sent to the engine (#5); a rerun with nothing changed makes 0 files while a
speaker change adds new files without deleting the old ones (#7); `--sample`-equivalent
(`generateSamples`) writes voice-and-text-named files into their own folder and never writes a
manifest (#8); a `probeFfmpeg` stand-in returning `false`, and a VOICEVOX URL nothing listens on,
each stop with a one-line reason and leave the directory empty (#9, both branches).
`test/scripts/audio/kana.test.ts` tests `normalizeKana`/`kanaMatches` standalone with explicit
long-vowel (`おう`/`ー`, `えい`/`ー`, `おお`/`ー`) and katakana/hiragana cases.
`test/scripts/audio/hash.test.ts` proves the filename is stable for identical inputs and changes
when any of the four inputs does.

No real VOICEVOX engine was ever reached and no real `ffmpeg` process ran against real audio in
any test or in building this; `static/audio/manifest.json` on disk is still the original empty
placeholder, confirmed by inspection after the full gate run.

## Gate failures
None — `npm run gates` passed on the first full run after implementation; no workarounds needed.

## What I could not verify
This is pure Node/TypeScript with no browser or running-server surface, so there is nothing here
that needed `verify-learn-japanese` or a live app. I could not and did not run the generator
against a real VOICEVOX engine (none is reachable in this sandbox, and the ticket explicitly asks
not to try) — the sandboxed fake-engine tests are the full extent of what's checkable before a
person with a real engine runs `npm run audio` on the Mac mini.

## Playbook
Followed `/pstack:poteto-mode`'s **Feature** playbook: traced the LJA-6 shapes the ticket builds
on, wrote the design up front, delegated the implementation to one `poteto-agent` (code-coupled,
single-owner work — one generator pipeline, not independent artifacts to fan out across), then
verified the diff and the gate run myself as the lead. The first delegate's process exited before
it committed; this pass reviewed its on-disk work against the design and the ticket's done-check,
found it correct, ran the gates, and committed it — no code changes were needed.
