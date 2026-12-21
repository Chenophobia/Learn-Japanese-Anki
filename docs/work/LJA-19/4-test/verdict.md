All checks complete. No processes left running (gates exits on its own; I started no server). Here is my verdict.

---

# Independent verification — LJA-19 (Talk tab)

## What I ran
- `sh scripts/gates.sh` → **exit 0**, 1090 tests pass, 0 fail (biome, tsc, knip, jscpd, no-comments, docs all green).
- Read the orchestrator's browser run at `.verify-evidence/orchestrator-check.txt` → **`drive: 14 flow(s) passed`, exit 0**, including the `talk` flow. Headless Chrome cannot start in this sandbox, so per the brief I rely on the orchestrator's out-of-sandbox run for the live browser checks.
- Read the full diff: `src/shared/talk.ts`, `src/server/talk.ts`, `src/server/http/app.ts`, `src/client/pages/Talk.tsx`, `Header.tsx`/`App.tsx`, both stand-ins, `harness.mjs`, the tests, and all docs.
- Confirmed no `server/main.ts` process is left running.

## What I found
- **Code matches the ticket.** Model from `CLAUDE_MODEL ?? "claude-haiku-5-5"` (step 5), `output_config.effort: "low"`, no temperature/prefill (per Known). `refusal`/`max_tokens` → `error` event, never `done`, and the client discards the partial on error while keeping a Retry button (step 11), commits the partial on Stop (step 4). Limits enforced before any Claude call: >60 lines / >500 chars → 400, over cap → 429, counted in memory per UTC day (steps 8, 9). Origin + auth + enabled guard shared via `requireTalkUser`; `sendJson` and the stream both set `cache-control: no-store`; 401 signed out (step 12). The system prompt and known-word list are built server-side and never serialized to the browser (step 13). No DB writes anywhere in the path (step 7).
- **Typing is clean.** No `any`, no `!`, no unsound `as`, no `@ts-`/ignore. External input is `unknown` then zod-parsed (`readJsonBody` → `safeParse`, NDJSON `JSON.parse` → `talkStreamEventSchema.parse`). The `satisfies TalkConfigData` is sound.
- **No comments** added to any TS/TSX.
- **Lean / subtract.** Net-new feature, nothing to delete. Reused `parseCardFaces`; factored the shared guard into `requireTalkUser` and one stream helper (jscpd green). `knownWords()` writes its own focused query rather than calling `practiceCards()` — the two share only the 3-line `userCards→cards→units` join skeleton (jscpd did not flag it); `practiceCards` additionally joins `reviewLogs` and returns scheduling fields Talk doesn't need, so a separate lighter query is defensible, not a true near-duplicate.
- **Docs are accurate and sufficient:** configuration.md gains the four Talk env vars with correct defaults, rationale.md explains the five non-obvious choices, architecture.md and CHANGELOG match the code.

### Note (does not block)
The **design note** claims the known-word list "reuses `practiceCards()`, **not a new query**." The shipped code writes a new, narrower query in `knownWords()`. The **build report** describes the final code accurately ("reuses `parseCardFaces`, vocab/grammar only"), so this is a stale planning-doc line, not a misdescription of what shipped, and the deviation yields a lighter query. Worth a one-line correction to the design note.

## What I could not check
- The browser-driven done-checks (1–4, 7, 10 and 320px header fit for all three states) I did not drive myself — the sandbox blocks headless Chrome. I verified them through the orchestrator's `.verify-evidence` run (talk flow PASS) plus code review, as the brief directs.

---

CHECK done-check 1: PASS - Orchestrator run shows the Talk entry, `/talk` current, and the 320px header fitting on one line in all three states.
CHECK done-check 2: PASS - Run logged "six starters offered" and the partner speaking first on choosing one.
CHECK done-check 3: PASS - Run logged the typed line appearing at once and the reply streaming in piece by piece.
CHECK done-check 4: PASS - Run logged "Stop ends the in-flight reply where it is"; code commits the partial on Stop.
CHECK done-check 5: PASS - Endpoint test asserts instructions/topic/known-words/history in the request and `CLAUDE_MODEL`/default model.
CHECK done-check 6: PASS - `buildPartnerInstructions` unit tests assert every point of step 6 for every topic, byte-for-byte stable.
CHECK done-check 7: PASS - Run logged New talk clearing to starters and no code path writes to the database.
CHECK done-check 8: PASS - Endpoint test asserts 429 past the cap, per user, with no further Claude call; counter is in-memory per UTC day.
CHECK done-check 9: PASS - Endpoint test asserts 400 over 60 lines / 500 chars with Claude never called.
CHECK done-check 10: PASS - Run logged the not-set-up message with no starters when `ANTHROPIC_API_KEY` is unset.
CHECK done-check 11: PASS - Endpoint tests assert error-never-done on refusal, max_tokens and upstream error; client drops the half-reply and shows Retry.
CHECK done-check 12: PASS - Tests assert 401 signed out, 403 cross-origin, and `no-store` on config and stream responses.
CHECK done-check 13: PASS - Key, instructions and known-word list are built server-side; only NDJSON deltas and `{enabled}` reach the browser.
CHECK done-check 14: PASS - The other 13 verify flows all passed in the orchestrator run.
CHECK typing: PASS - No `any`, non-null, unsound assertion, or ts-ignore added; external data is parsed from `unknown` via zod.
CHECK comments: PASS - The diff adds no comment to any TypeScript or TSX file.
CHECK subtract: PASS - Net-new feature; shared guard and stream helper were factored out and `parseCardFaces` reused rather than duplicated.
CHECK lean: PASS - No near-duplicate gates could not see; `knownWords` differs materially from `practiceCards` and no code is left dead.
CHECK notes: PASS - The build report accurately describes the shipped code; one stale design-note line (reuse of `practiceCards`) is noted but does not misdescribe what shipped.
CHECK docs: PASS - configuration.md, rationale.md, architecture.md and CHANGELOG match the code and omit nothing a reader now needs.

VERDICT: PASS+NOTES
