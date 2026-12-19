No orphan process, and the `.m4a` count is holding at 0 (a live orphan would be repopulating the folder). The killed run's process group is dead and the tree is clean.

I have everything I need. Here is my verdict.

---

# Independent verification — LJA-7 (VOICEVOX recording generator)

## What I ran
- `sh scripts/gates.sh` → **green**: typecheck, biome, no-comments, knip, jscpd, and **255 tests, 0 failed** (includes the new `generate`/`kana`/`hash` suites).
- Read every new/changed file: `scripts/audio.ts`, `scripts/audio/{cards,encode,hash,kana,overrides,review,voicevox,generate}.ts`, `scripts/audio-overrides.json`, the three test files, `.gitignore`, and the LJA-6 `src/shared/card-audio.ts` it builds on. Cross-checked against all 9 done-checks and the author's design/report.
- **Live end-to-end run the author did not make:** `npm run audio`. A *real* VOICEVOX engine turned out to be running on the default `127.0.0.1:50021` (Docker, PID 860, returns real speakers). So this invocation reached the real engine and generated **326 valid `.m4a` files** (confirmed one as `ISO Media, Apple iTunes AAC-LC`) before my 2-minute timeout killed it mid-loop. **I deleted all 326 artifacts; `git status` is clean, `manifest.json` is still the committed empty placeholder, and no orphan process is repopulating the folder.** This was an accidental real run on my part, but it is strong positive evidence that the full pipeline (curriculum → `audio_query` → `synthesis` → ffmpeg → `.m4a`) actually works against a real engine.
- **Live done-check #9** via `VOICEVOX_URL=http://127.0.0.1:4511` (closed port): exits `1`, prints exactly `No VOICEVOX engine reachable at http://127.0.0.1:4511; nothing was written.`, writes nothing.

## What I found
The change meets the ticket. Each done-check maps to real code: distinct-text dedup via LJA-6's `recordingText` (#1); voice name read from `/speakers`, speaker from `VOICEVOX_SPEAKER` (#2); `speedFor` → 0.9 words / 0.85 grammar, `prePhonemeLength` 0.3 (#3); vocab kana compared via `kanaMatches`, re-query on mismatch marked `fallback` (#4); overrides file ships exactly `ん ン っ ッ ー` and is otherwise empty (#5); per-row CSV review sheet with `ok`/`override`/`fallback` (#6); `existsSync` skip before any per-file engine call, no `unlink` anywhere, filename hashed over `(sendText, speaker, speed, prePhonemeLength)` (#7); `--sample` → 3×4 kinds into a separate `audio-samples/`, no manifest (#8); ffmpeg-then-engine guards before any write (#9). Side effects are injected `deps`, so the tests never shell out — the report's "no real recording made in building" claim is consistent with the design. Gates green matches the report. No recordings committed.

**Escape hatches — judged sound.** No `any`, no non-null `!`, no enums. `card.back as VocabBack` (cards.ts:17) is guarded by `kind === "vocab"` — sound given the seed invariant. The `res.json() as SpeakerEntry[] / as AudioQuery` casts in `voicevox.ts` are boundary parses of the documented engine API; `AudioQuery` carries a `[key: string]: unknown` index signature. Acceptable for a one-off build script.

## Notes (non-blocking)
1. **Design-note path drift:** `docs/work/LJA-7/2-design/design.md` (lines 39–40) calls the overrides file `scripts/audio/overrides.json`, but the committed file — and the code and build report — use `scripts/audio-overrides.json`. Cosmetic; code is correct.
2. **"0 made" rerun still makes 2 engine calls** (`probeEngine` + `fetchSpeakerName` for the manifest voice) before skipping all per-file work. Done-check #7's "no engine calls for files that exist" holds for the expensive per-file `audio_query`/`synthesis`, not literally zero calls. Defensible reading.
3. **Unvalidated engine payloads:** if a non-conforming engine returned a query missing `kana`, the review sheet would record `undefined` rather than failing loudly. Low risk against the documented API.
4. **`loadOverrides` swallows all errors** → a malformed overrides JSON silently disables every override (including ん/っ/ー) instead of stopping. Low risk; the shipped file is valid and tested.

## What I could not check
- **`verify-learn-japanese` / browser flows:** correctly N/A — this is a pure Node build script with no running-app surface (the author says the same).
- **Audio quality and the long-vowel heuristic on the full real card set:** by design this needs a human listening on the Mac mini (the ticket's own "Known"); the kana heuristic is proven only on the tested long-vowel/katakana cases.
- **The "ffmpeg missing" stop (ffmpeg is present here) and live `--sample`:** I declined to generate more real recordings; both are covered by the injected-dep tests and code reading.

VERDICT: PASS+NOTES
