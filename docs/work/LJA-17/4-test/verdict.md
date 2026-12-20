I have everything needed. No processes left running, tree is clean, I made no edits.

## Verification of `agent/LJA-17` — Practice listening mode

### What I ran
- `sh scripts/gates.sh` → **gates: ok**, tests 718/718 pass (includes `test/shared/listening.test.ts`).
- `node scripts/check-docs.mjs` → **docs: ok (11 pages)**.
- Read the full diff (`main...HEAD`), the ticket, design note, build report, documentation note, and the orchestrator's live browser run at `.verify-evidence/orchestrator-drive.txt` (12/12 flows PASS, including `practice-listening`).
- Scanned every added TS/TSX line for escape hatches and comments (both greps empty).
- I could **not** drive headless Chrome myself (sandbox blocks it, as expected), so the live done-check evidence is the orchestrator's run plus code reading.

### What I found
- **The change subtracts before it adds.** The duplicate Fisher-Yates in `practice-deck.ts` was deleted and replaced by a shared generic `shuffle` (`src/shared/shuffle.ts`), `StudyCard`'s `FrontFace`/`BackFace` were exported and reused for the full-card reveal rather than reimplemented, and `PlaySoundButton` gained a `size` prop instead of a second button component. No new per-kind rendering.
- **Typing is sound.** No `any`, no `!`, no `as` (not even `as const`), no `@ts-*`. The one escape-hatch-shaped line, `const _exhaustive: never = faces` in `englishAnswer`, is the standard exhaustiveness guard — sound.
- **Autoplay production code is untouched from `main`.** `player.ts` and `useCardAudio.ts` are absent from the diffstat, matching the build report's account that rounds 1–10 of autoplay chasing were all reverted and the real defects were test-fixture/test-timing issues. The report is unusually long but honest about that trail.
- **Eligibility/distractor logic is internally consistent:** `listeningPool` guarantees ≥4 distinct answers per kind across the whole learned set, so `buildListeningChoices` can always find 3 distinct wrong answers ≠ the right one. Unit tests prove per-kind answers, distinct wrongs, and the step-8 leave-out rules.
- **Docs match the code:** CHANGELOG line and the new `rationale.md` "Listening" section accurately describe the parsing, whole-learned-set eligibility, and no-write/no-stored-score behaviour.

### Notes (not failures)
- **Done-check 8's empty state was not exercised live.** The verify pool always had 10 eligible cards, so `NothingToHear` ("Back to Cards") never rendered in the orchestrator run. The leave-out *logic* is unit-tested and the component exists and is wired, but the empty UI itself was not seen on the running app.
- **Done-check 3, first turn:** on a cold `?mode=listen` load/reload the very first recording does **not** auto-play (Chrome's autoplay policy needs a real gesture); the big Play button starts it, and every later turn auto-plays — which is what the orchestrator verified. The CHANGELOG's generic "plays a card's recording" is not untrue, but the "once on its own" guarantee holds only after the first gesture, same constraint the existing Cards autoplay lives under.
- **Minor near-duplicate:** `shuffle.ts` and `practice-deck.ts` each keep a tiny private `at()` helper. jscpd passed; not worth changing.

### What I could not check
- Live browser behaviour myself (sandbox); I relied on the orchestrator's `orchestrator-drive.txt` (all 12 flows PASS) and code reading. Clicking choices and keys 2–4 (vs the flow's key "1") and the 4–6-card wrong-answer return window were not individually driven live; both rest on reused, unit-tested logic (`practice-deck.ts`, `ChoiceButton`).

CHECK done-check 1: PASS - orchestrator run logged the Cards/Listening switch setting `mode=listen` and the mode surviving a reload, and `MODE_OPTIONS` is array-driven for a third mode.
CHECK done-check 2: PASS - `listeningPool` draws from the topic/weak-spot `cardIds`, keeps only cards with a recording, and the orchestrator saw the "10 cards can be heard" count line.
CHECK done-check 3: PASS - orchestrator saw the Play button and R key replay and later turns auto-play, Japanese hidden pre-answer, and the Cards sound switch is not rendered in Listening; first cold-load turn needs the Play click per browser policy.
CHECK done-check 4: PASS - four choices shown live, and unit tests prove the right content per kind with three distinct wrong answers of the same kind, none equal to the right one.
CHECK done-check 5: PASS - orchestrator picked with the number key, saw the full card revealed with a Next button and the score update; click and keys 2-4 rest on the same component path.
CHECK done-check 6: PASS - the "N of M right" running score updated live and lives only in component state, written nowhere.
CHECK done-check 7: PASS - the endless shuffled deck ran live across many turns and the defer-four-to-six return is the same unit-tested `practice-deck.ts` logic, reused unchanged.
CHECK done-check 8: N/A - the leave-out rules are unit-tested and `NothingToHear` is wired, but the verify pool was never empty so the empty-state UI was not observed on the running app.
CHECK done-check 9: PASS - `user_cards` and `review_logs` counts were identical before and after Listening in the live run.
CHECK done-check 10: PASS - the `practice`, `practice-weak-spots`, and `study` flows all passed, and the Cards branch of `Practice.tsx` is unchanged in behaviour.
CHECK typing: PASS - greps over added lines find no `any`, non-null `!`, `as`, or `@ts-*`; the lone `never` assignment is a sound exhaustiveness guard.
CHECK comments: PASS - the grep for `//`, `/*`, `*/` over added TS/TSX lines is empty.
CHECK subtract: PASS - the duplicate Fisher-Yates left `practice-deck.ts` for a shared `shuffle`, and `FrontFace`/`BackFace` and a `size`-prop `PlaySoundButton` were reused instead of new code.
CHECK lean: PASS - no dead code introduced; the only near-duplicate is a 3-line `at()` helper that jscpd accepted.
CHECK notes: PASS - the design note and build report describe the real code, including the honestly-recorded revert of the autoplay work, which the diff confirms.
CHECK docs: PASS - the CHANGELOG line and `rationale.md` Listening section match the code and `check-docs.mjs` is green.

VERDICT: PASS+NOTES
