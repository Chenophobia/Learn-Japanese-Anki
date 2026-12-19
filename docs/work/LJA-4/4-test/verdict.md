## Independent verification — LJA-4 "Study a card"

**Goal:** a React user can study their queue — see a card, flip it, rate it, advance — with the same scheduling, keyboard handling and safety as the SvelteKit original.

### What I ran
- `sh scripts/gates.sh` → **exit 0**. typecheck, biome, no-comments, knip, jscpd(src), and **216 tests, 0 fail**. Includes the new `GET /api/study` and `POST /api/study/rate` describes (401/403/400/409/200, empty states, `laterToday`, `curriculumFinished`) and the `shouldRevalidate` in-flight/revealed suites.
- Read the orchestrator's `.verify-evidence/orchestrator-drive.txt`: `drive.mjs all` → **5/5 flows PASS**, `exit 0`. The `study` flow drove done-check steps 1–5 and 8 end to end (New pill, counts, flip with `inert`/`aria-hidden` front, Again/Hard/Good/Easy with intervals `1m,6m,10m,8d`, keyboard rating advance, before-reveal key ignored, field/modifier/repeat guards, double-click records exactly one review, stale-rating 409 banner + current card, visibility toggle keeps reveal).
- Read the full diff (server `app.ts`, `scheduler.ts`, `StudyCard.tsx`, `Study.tsx`, tests, `study.mjs`, `shell-theme.mjs`), the design note, the build report, and `rationale.md`.
- I did **not** run the browser flows myself (headless Chrome is blocked in this sandbox, as expected); I relied on the orchestrator's saved run for those.

### What I found
- **Code matches the design note and report.** `handleStudy`/`handleRate` re-derive the expected card and return 409 on mismatch with the exact ticket string, recording nothing (`recordReview` is only reached after the identity check). `requireUser` is the de-duplicated auth check the report claims. `RatingPreview` is exported and consumed as the client type.
- **The round-2 fix is real in the code, not just the report.** The `cardId`-reset effect (`Study.tsx:216-220`) sets only `revealed`, never touches `error`; `error` is cleared solely at the top of `rate()`. So the 409 banner survives the follow-up `load()` — matching the Svelte `form`-vs-`data` separation that `rationale.md` describes. The orchestrator's step-5 pass confirms it behaviorally.
- **The double-submit guard is sound.** `submittingRef` is read and set synchronously inside `rate()` before the `await`, so a same-tick double click (and the keyboard path, which clicks the same button) collapses to one request. Flow confirms exactly one review recorded.
- **Keyboard guards are correct:** `onKeydown` bails on no-item, modifier/alt/ctrl/meta, repeat, or an editable target; rating keys additionally require `revealed && !submitting`; space skips when focus is on a button/link. All exercised by the flow.
- **Escape hatches are sound.** Boundary casts (`raw as Record<string, unknown>`, `target as HTMLElement`) are standard guarded-boundary parses. The `biome-ignore` on the cardId-reset effect is legitimate (the effect must fire on identity change only). The per-kind casts in `StudyCard.tsx` (`(front as { char: string }).char`, etc.) are **not** type-checked because `CardFront`/`CardBack` are non-discriminated unions, but they are sound given the data contract: `front`, `back` and `kind` all derive from the same card row, so `kind` reliably selects the matching shape.

### What I could not check
- **Done-check items 6 and 7 were not driven on the running app by anyone.** The verify queue is all-kana, so only the kana faces render in the orchestrator run; kanji/vocab/grammar faces (item 6) and the three empty states (item 7) are typechecked and server-tested but never seen rendered. The author disclosed this in the report's "Not verified" section. The component logic and server flags for both are present and unit-tested, so the risk is low, but it is unproven on the live app.
- The 200 ms slide / `inert` flip timing and reduced-motion collapse — present in code, not independently measured here.

No defects that a rerun would reproduce. Gates are green, every driven done-check step passes, and the code faithfully implements what the notes claim. The only gap is that two of the eight done-check items were verified by tests and code inspection rather than on the running app.

I started one background process (`gates.sh`); it completed and I confirmed no study server or `drive.mjs` processes are left running.

VERDICT: PASS+NOTES
