All checks complete. Everything verifies cleanly. Let me write the verdict.

---

# Independent verification — LJA-21 (Talk tab: speak to the partner)

## What I ran
- `sh scripts/gates.sh` → **`gates: ok`**, 1128 tests pass (typecheck, biome, no-comments, external-data-unknown, knip, jscpd all clean).
- Read `.verify-evidence/orchestrator-check.txt` (the out-of-sandbox browser run, since headless Chrome cannot start in this sandbox): **`[talk] PASS`**, **`drive: 14 flow(s) passed`**, **`exit 0`**.
- Read the full diff `main...agent/LJA-21`: `whisper.ts`, `app.ts`, `shared/talk.ts`, `Talk.tsx`, the server tests, both stand-ins, the verify harness/flow, and all four docs pages.
- Confirmed no app/Chrome process left running (I started none; only the test runner, which exits).

## What I found
- **The code matches the notes.** `readBodyBytes` is genuinely extracted from `readJsonBody` and shared by the 8 KB JSON path and the 2 MB clip path — a real subtraction, no second copy. The route ordering is exactly as the report claims: origin → auth → 404 (WHISPER_URL unset) → 413 → 502 → 200. The client raw-bytes design and the `MicState` union (`idle | recording | transcribing`) are as described.
- **The merge is sound.** The round-4 report describes merging `main` (LJA-20/LJA-22) and grafting the mic into the decomposed `ActiveTalkFooter`. Pressing the mic now calls `queue.stopAll()` — the same path Stop/New talk/send use — satisfying done-check 6 for real, and the orchestrator run confirms it (`[talk] step 6 … stops the partner's speech (LJA-20)`).
- **Server tests cover the required cases** (steps 2, 5, 8, 9, 10): `language=ja`, `response_format=json`, `file` present, trimmed text, 413 over 2 MB forwarding nothing, 404 unset, 502 on error and on unreachable, 401 signed out, 403 cross-origin. The clip is read into a memory buffer and never written to disk or DB.
- **No escape hatches.** No `any`, no non-null `!`, no `as` beyond prose, no `@ts-ignore`/`@ts-expect-error`, no TS/JS comments added. External data is `unknown` then zod-parsed (`whisperReplySchema`, `talkTranscribeResponseSchema`).
- **Docs match.** CHANGELOG, architecture (Whisper flow + `whisper.ts` code-map), rationale (raw-bytes + `stopAll()` bullets), configuration (`WHISPER_URL`) all describe shipped behaviour; `npm run docs` is part of the green gates.

Two honest notes (not failures):
- **Done-check 4** (sub-0.4 s discard, empty text → "I didn't catch that") and the **30 s auto-stop half of done-check 5** are client-only and were not exercised by any run. The diff is correct (`MIN_CLIP_MS` guard, `setTimeout(MAX_CLIP_MS)`, empty-trim → `NO_SPEECH_MESSAGE` with no `appendUserLine`), but I did not see them on a running app.
- The verify stand-in `stand-in-whisper.ts` (test) and `stand-in-whisper.mjs` (verify) are two small servers for two different harnesses — not a near-duplicate worth merging; each mirrors its sibling stand-in (Claude/VOICEVOX) by the repo's own convention.

## What I could not check
Anything requiring a browser: I relied on the orchestrator's out-of-sandbox run for done-checks 1, 2, 3, 6, 7. Done-check 4 and the auto-stop in 5 are diff-verified only.

---

CHECK done-check 1: PASS - orchestrator run shows holding the mic records and shows a live indicator with elapsed seconds, and the input carries `data-testid="talk-input"` so Space-when-unfocused is sound.
CHECK done-check 2: PASS - server test asserts ja/json/file and trimmed text, and the transcribed line flows through the same `appendUserLine`→reply path a typed line uses, so it counts against the same cap.
CHECK done-check 3: PASS - orchestrator run shows the listening state on release and the diff disables mic/Send/input while `micState` is busy or streaming.
CHECK done-check 4: N/A - the sub-0.4s discard and empty-text "I didn't catch that" are client-only and were not exercised on a running app, though the diff implements both correctly.
CHECK done-check 5: PASS - a passing server test proves the 2 MB clip is refused with 413 forwarding nothing; the 30s auto-stop is verified by the diff only.
CHECK done-check 6: PASS - orchestrator run shows pressing the mic stops the partner's speech (LJA-20) and `startRecording` calls `queue.stopAll()`.
CHECK done-check 7: PASS - orchestrator run shows a refused microphone gives a one-line message and typing still works, and `getUserMedia` is called lazily only on first press.
CHECK done-check 8: PASS - server test returns 404 with `WHISPER_URL` unset and `transcribeEnabled` is `Boolean(whisperUrl())`, so the button is hidden when unset.
CHECK done-check 9: PASS - server tests return 502 on a Whisper error and when unreachable; the client shows a one-line message and adds nothing.
CHECK done-check 10: PASS - server tests return 401 signed out and 403 cross-origin, and the clip is held only in a memory buffer, never written to disk or the database.
CHECK typing: PASS - the diff adds no `any`, no non-null assertion, no unsound `as`, and no ts-ignore/ts-expect-error; external JSON is `unknown` then zod-parsed.
CHECK comments: PASS - no TypeScript or JavaScript comment is added anywhere in the diff.
CHECK subtract: PASS - `readJsonBody`'s accumulate-with-cap loop was extracted into the shared `readBodyBytes` instead of copied, and no speculative LJA-20 hook was left behind after the real `stopAll()` wiring landed.
CHECK lean: PASS - the two Whisper stand-ins serve different harnesses and mirror existing siblings rather than duplicating each other, and no added code is left dead or unneeded.
CHECK notes: PASS - the design note and build report (including the four bug-fix rounds and the merge) describe what the code actually does, confirmed against the diff.
CHECK docs: PASS - CHANGELOG, architecture, rationale and configuration accurately describe the shipped mic feature and `WHISPER_URL`, and `npm run docs` passes inside the green gates.

VERDICT: PASS+NOTES
