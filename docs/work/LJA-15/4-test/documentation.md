# LJA-15 documentation check

## Changed

- `CHANGELOG.md`: added one line under Unreleased > Changed for the Weak spots switch, ending `(LJA-15)`. It changes what a user sees in Practice.
- `docs/explanation/rationale.md`: already carries the Practice notes for this ticket (written during the build, the one file the design allowed it to touch). Reread against the code; still true, left as is.
- `docs/architecture.md`: left alone. Its `practice.ts` code-map row and its rules already describe the feature at the level that page holds; nothing on it became false.
- No how-to or reference page added. Weak spots is an in-app Practice feature, not an operator task or an environment setting, so it has no place in `docs/how-to/` or `docs/reference/configuration.md`.
- `docs/README.md`: left alone, nothing new to index.

## Evidence

- `git diff main...HEAD --stat` for the file list; `tickets/ready/LJA-15.md`, `docs/work/LJA-15/2-design/design.md`, `docs/work/LJA-15/3-build/report.md` for intent.
- `src/client/pages/Practice.tsx` (summaryLine, missedLine, NoWeakSpots) and `src/shared/practice-topics.ts` (cardsInPlay, WEAK_SPOT_CAP) read directly, to check the rationale.md wording against the real code.
- `grep -n -i "practice\|weak" README.md docs/architecture.md docs/README.md` — only the existing generic `practice.ts` row, confirming no other page names this feature.
- `node scripts/check-docs.mjs` — `docs: ok (11 pages)`, run after the CHANGELOG edit.

## Not verified

- The feature's behaviour on the running app; that is the build's and the orchestrator's `drive.mjs` run, not a documentation check.
