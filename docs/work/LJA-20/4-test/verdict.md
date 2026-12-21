I have everything needed. Gates green, orchestrator verify green across all 14 flows, server/shared tests cover the endpoint and synthesis spec, and the code matches the notes. Let me confirm no process I started is lingering — I only ran `gates.sh` (completed, exit 0), plus git/grep/sed; I started no server.

---

# Independent verification — LJA-20 (Talk tab speaks its replies)

## What I ran
- `sh scripts/gates.sh` → **exit 0**, `gates: ok`, 1112 tests / 103 suites, 0 fail (typecheck, biome lint+format, no-comments, external-data, knip, jscpd all green).
- Read the full diff vs `main` (23 files, +1303/−120), the design note, build report, doc note, and the ticket.
- Read `.verify-evidence/orchestrator-check.txt`: the orchestrator's out-of-sandbox `node tools/verify/drive.mjs all` → **14 flows passed**, including the `talk` flow. I could not run the browser flow myself (headless Chrome is blocked in this sandbox, as expected).
- Scanned the TS/TSX diff for escape hatches; read `talkSpeech.ts`, `player.ts`, `Talk.tsx`, `src/server/talk.ts`, `app.ts`, both stand-ins, and the endpoint/synthesis tests.

## Done-check evidence (running app, from the orchestrator's talk flow unless noted)
- **1** — sentences requested in order `["いらっしゃいませ。","こちらへどうぞ。","何になさいますか。"]` while arriving; the serial queue (`drain`/`playToEnd`) guarantees one-at-a-time playback. Seen.
- **2** — first `/synthesis` at `...360291`, stream ended at `...361540` (~1.25s gap), so speech began well before the reply finished. Seen (playback is request-driven; verify browser is muted per the ticket).
- **3** — spoken sentence `いらっしゃいませ。` marked in the text. Seen.
- **4** — sound toggle is `useAutoPlaySound`/`AutoPlayToggle` (the LJA-6 choice); with sound off no request and no speaker button. Seen.
- **5** — Stop dropped the rest of the queue (1 dispatched, none after); New talk cleared it; leaving the page calls `queue.stopAll()` in the unmount effect; `send()` calls `stopAll()` before a new line. Seen (Stop/New talk on app; the other two by code path).
- **6** — speaker button beside a partner line replayed it in order. Seen.
- **7** — speech endpoint: server integration tests prove 401 signed-out, 403 cross-origin, 400 over 200 chars, 503 with URL unset, 502 on engine error, 200 `audio/wav`; `synthesizeSentence` test proves `speedScale 0.9`, `prePhonemeLength 0.3`, speaker from `VOICEVOX_SPEAKER`. Proven by real-HTTP tests + the build report's manual run.
- **8** — `Voice: VOICEVOX — <name>` credit shown while a voice is in use. Seen.
- **9** — with `VOICEVOX_URL` unset, no sound controls, no request, typed talk unchanged. Seen.
- **10** — engine error → 502 → client `onUnavailable` renders one quiet "The voice is unavailable right now." line; `synthesizeSentence` returns `null` with no retry. Proven by server tests + client code path (no browser step in the orchestrator log).
- **11** — the endpoint only proxies bytes (`res.end(audio)`); no db or fs write anywhere in the diff; all other flows (study/practice/stats/card-audio) passed unchanged in the orchestrator run. Seen/verified.

## Findings
- **Typing is clean.** No `any`, no non-null `!`, no `as` casts (none added), no `@ts-ignore`/`@ts-expect-error`. External data is parsed: request body via `talkSpeechRequestSchema`, config via `talkConfigSchema`, blob fetched as bytes. The one `satisfies TalkConfigData` is sound.
- **Subtraction done.** `scripts/audio/voicevox.ts` and its test were moved (pure rename, 0 content change) into `src/server/`, and `generate.ts` imports the single copy — no second client kept. The sound toggle, replay button and voice credit reuse the exact Study/Practice components, not new ones.
- **No near-duplicate of concern.** The two stand-ins (`test/support/stand-in-voicevox.ts` returning opaque bytes for endpoint tests, `tools/verify/lib/stand-in-voicevox.mjs` building a real silent WAV Chrome can play) serve different runtimes (TS test vs `.mjs` verify harness that cannot import TS) and different purposes, mirroring the existing `stand-in-claude.mjs`. jscpd is green.
- **Notes/report match the code.** The Stop-race fix (controller kept live through the whole `speak()` via `finally`) and the `parsed.pathname` fix are present as described. The turn id is allocated in `runStream` before streaming and reused on commit, so the mark survives the swap.
- **Docs are accurate.** `configuration.md` correctly states the server has no `127.0.0.1:50021` fallback while `npm run audio` does; `architecture.md` and `rationale.md` additions are true. Minor: the doc note says "six Talk entries added" to `rationale.md` but five were added — a miscount in the note, not in any page.

## What I could not check
- The `/talk` page in a real browser (sandbox blocks headless Chrome); I relied on the orchestrator's out-of-sandbox run, which passed.
- Done-checks 7 and 10 were proven by real-HTTP server tests and the author's manual run, not a browser step in the orchestrator log.

```
CHECK done-check 1: PASS - the orchestrator flow saw sentences requested in order while the reply streamed, and the serial queue prevents overlap.
CHECK done-check 2: PASS - the first synthesis request fired ~1.25s before the stream ended, so speech began before the reply finished arriving.
CHECK done-check 3: PASS - the flow saw the spoken sentence marked in the text.
CHECK done-check 4: PASS - the toggle reuses the LJA-6 remembered choice and sound-off made no request in the flow.
CHECK done-check 5: PASS - Stop and New talk emptied the queue in the flow, and leaving the page and sending a line call stopAll in code.
CHECK done-check 6: PASS - the flow replayed a partner line via its speaker button.
CHECK done-check 7: PASS - server integration tests prove the status codes, 200 audio/wav, and speed 0.9 / pre-phoneme 0.3 / VOICEVOX_SPEAKER against a stand-in engine.
CHECK done-check 8: PASS - the flow saw the "Voice: VOICEVOX — <name>" credit while a voice was in use.
CHECK done-check 9: PASS - the flow confirmed unset VOICEVOX_URL hides all sound controls and leaves typed talk working.
CHECK done-check 10: PASS - server tests prove 502/null-no-retry and the client renders one quiet unavailable line.
CHECK done-check 11: PASS - the endpoint only proxies bytes with no db or fs write, and all other flows passed unchanged.
CHECK typing: PASS - the diff adds no any, no non-null assertion, no as cast, and no ts-ignore/ts-expect-error.
CHECK comments: PASS - no-comments.sh is green and the diff adds no TS/JS comment.
CHECK subtract: PASS - voicevox.ts was moved not copied, generate.ts imports the one copy, and the sound toggle/credit/replay reuse existing components.
CHECK lean: PASS - the two stand-ins differ by runtime and purpose like the existing stand-in-claude, and no code is left dead; jscpd and knip are green.
CHECK notes: PASS - the design note and build report describe the code accurately, including the Stop-race and pathname fixes.
CHECK docs: PASS - CHANGELOG, architecture, configuration and rationale match the code, with only a harmless "six vs five" miscount in the doc writer's own note.
```

VERDICT: PASS+NOTES
