Independent verification of `agent/LJA-8` vs `claude/project-thread-6gxuya` (ticket LJA-8, Practice tab). Goal restated: give the non-author live verdict — does this branch meet the ticket's done-check and CLAUDE.md's bar.

## What I ran
- `sh scripts/gates.sh` → **exit 0**, `gates: ok`, 285 tests pass / 0 fail.
- Read the orchestrator's real-Chrome run at `.verify-evidence/orchestrator-drive.txt` → **all 9 flows PASS** (`drive: 9 flow(s) passed`, `exit 0`), including `practice` (steps 1–7, 320px header, tables unchanged) and `card-audio` (the fixed flow, autoplay-off Play-sound assertion included).
- Read the diff, both author notes, and the touched source (`player.ts`, `practice.ts`, `app.ts handlePractice`).
- Did **not** drive headless Chrome myself — blocked by the sandbox, as expected; I relied on the orchestrator's saved run for the browser assertions.

## What the change actually is
The merge base already contains the Practice feature. The two commits under review are:
1. A one-line confirmation of the Practice done-check (no code change).
2. The `card-audio.mjs` verify-flow fix.

So the only code change is **test-flow only** — no `src/` edits, no new type assertions, no new dependency.

## Findings
- **The card-audio fix is sound.** `assertReplayed` now passes when `seeked` fired **or** audio went paused→playing across the trigger. I confirmed the rationale against `src/client/audio/player.ts:25`: `play()` unconditionally sets `currentTime = 0`. When autoplay is off and the card never played, `currentTime` is already 0, so the reset is a no-op that fires no `seeked` in Chrome — the original false negative the orchestrator hit. The new branch is **additive**: at the two autoplay-on call sites the audio is already playing (`wasPaused=false`), so they still require the stronger `seeked` proof; only the autoplay-off case uses the paused→playing signal, where "from the start" is guaranteed because `play()` resets to 0. A genuinely dead Play-sound button still fails the check (stays paused, no seek). No false positive introduced.
- **Code matches the notes.** `handlePractice` (`app.ts:199`) calls `requireUser` first (401 on signed-out) and `sendJson` is `no-store`; `practiceCards` scopes strictly by `eq(userCards.userId, userId)` and inner-joins `userCards`, so only the signed-in user's rated cards appear — matching done-check steps 2, 10, 13. The report's "session pickup, no source change" claim is consistent with the diff.
- **Escape hatches:** the diff adds none. The pre-existing `as PracticeKind` in `parsePracticeKind` is guarded by a `PRACTICE_KINDS.includes` check before the assertion (sound boundary parse); `as UnitKind` reads trusted DB rows, consistent with existing code. Neither is part of this change.

## What I could not check
- Browser-rendered interaction and the 320px header fit — no headless Chrome in the sandbox. Covered by the orchestrator's run, which passed.
- I did not re-drive the full Practice feature myself; I verified it through gates + the orchestrator flow output + reading the handler, as the sandbox dictates.

No processes left running (confirmed: none for app/server/verify). I made no edits, commits, or reverts.

VERDICT: PASS
