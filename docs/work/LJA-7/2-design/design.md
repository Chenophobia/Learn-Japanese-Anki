# LJA-7 design: VOICEVOX recording generator

## Found
- `scripts/audio.ts` is a stub entry only `package.json` points at; nothing exists yet.
- `src/shared/card-audio.ts` already has `recordingText(kind, front, back)` and the
  `AudioManifest = { voice; recordings: Record<text, filename> }` shape (built in LJA-6). Reuse both as-is.
- Cards come from `curriculum` in `src/server/seed/index.ts` (chapters → units → cards), each unit
  carrying its `UnitKind` and each card a `front`/`back` pair (`src/shared/cards.ts`).
- The app's audio folder is `static/audio/` (Vite `publicDir`); `static/audio/manifest.json` already
  has the empty shape. Server serves `/audio/*` straight from there once built.
- No kana-normalization helper exists yet. VOICEVOX's `audio_query.kana` is katakana with accent
  marks; card readings are hiragana, sometimes spelling a long vowel as `おう`/`えい` where the
  engine would say `ー`.
- `test/server/http/serve.ts` shows the house pattern for a fake server in tests: `node:http`
  `createServer`, `listen(0, ...)`, read the assigned port. The same pattern stands in for VOICEVOX.

## Shapes considered
- Hash the filename on the card's *text* alone vs. on *(text, speaker id, speed, pre-phoneme length)*.
  Chose the latter — it is what makes "changing the voice or a setting makes new files" (#7) and
  "never deletes a file" true for free, with no separate dirty-tracking.
- Kana comparison: full G2P reimplementation vs. a small mora-vowel table that (a) strips VOICEVOX's
  accent/pause marks, (b) folds katakana to hiragana, (c) collapses `ー` and the `おう`/`えい`
  long-vowel spellings into the preceding mora's vowel. Chose the table — it is linguistically
  imperfect (that ambiguity is exactly why the ticket asks for an overrides file and a review sheet),
  but it is small, pure, and testable on its own.
- Testability: real HTTP calls to a same-process fake VOICEVOX server (cheap, matches house style)
  vs. injecting an HTTP client. Chose real HTTP. ffmpeg cannot run in CI/sandbox, so the one seam that
  *is* injected is the WAV→m4a encoder (`encode: (wav) => Promise<Buffer>`), swapped for a stand-in in
  tests — this is what lets the report truthfully say no real recording was made.

## Chosen shape
`scripts/audio/` holds pure/testable pieces (`kana.ts`, `hash.ts`, `cards.ts`, `overrides.ts`,
`generate.ts`) behind an injected-deps `generateAudio(deps)`; `scripts/audio.ts` is the thin CLI that
wires real deps (real VOICEVOX fetch calls, real ffmpeg via `node:child_process`, real curriculum,
real paths) and handles `--sample`, the two stop-with-reason checks (engine unreachable, ffmpeg
missing), and printing the run summary.

## Files expected to touch
- `scripts/audio.ts` (new), `scripts/audio/*.ts` (new: kana, hash, cards, overrides, voicevox,
  encode, generate, review), `scripts/audio/overrides.json` (new, ships the ん/っ/ー entries).
- `test/scripts/audio/*.test.ts` (new).
- `.gitignore` (add the review sheet and sample-output paths — not committed per the ticket).
- No changes to `src/`, the schema, the migration, the seed data, or `package.json` scripts.

## Risks
- The long-vowel heuristic will mis-handle real え-row ambiguities (命令 vs. 敬語-style words); that is
  the acknowledged gap the overrides file and review sheet exist to catch, not a bug to fix here.
- Sample-mode output location and the review-sheet path are my own choice (ticket says "outside the
  app's audio folder" / "not committed" but not exactly where); documented in the build report.
