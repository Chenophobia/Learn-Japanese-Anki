# LJA-17 documentation report

## Changed
- `CHANGELOG.md`: added one line under Unreleased/Changed for the Cards/Listening switch, `?mode=listen`, and the keys (1-4, R, Space/Enter), ending `(LJA-17)`. This is the first user-visible line for this ticket; none existed yet.
- `docs/explanation/rationale.md`: nothing to change. The build already added a correct "Listening" section (English-from-brackets parsing, whole-learned-set eligibility/distractors, no request/no stored score) and it matches the code as it stands.
- `docs/architecture.md`: nothing to change. No new top-level folder; `src/client/` and `src/shared/` already cover the new files generically, matching how LJA-14/15/16 also left this page alone.
- No new how-to or reference page: this ticket adds an in-app mode, not an operator task or a setting.

## Evidence
- `git diff main...HEAD --stat` for the file list; `git diff main...HEAD -- docs/explanation/rationale.md` to read what the build already wrote there.
- Read `src/shared/listening.ts` to confirm `englishAnswer`'s per-kind bracket parsing and `listeningPool`'s whole-learned-set eligibility match the rationale text.
- `git diff 970ee60 -- src/client/audio/player.ts src/client/pages/Practice.tsx` is empty, confirming production code matches the state the rationale entry describes (report round 9/10: reverted to the first commit).
- `git log --oneline --all -- docs/architecture.md`: only the original doc-standard adoption touches this page; LJA-14/15/16 never did.
- `node scripts/check-docs.mjs` → `docs: ok (11 pages)`.

## Not verified
- `npm run gates` was not re-run here; the build report already records it green on the final commit.
- The browser verify flow (`tools/verify/drive.mjs`) was not run; headless Chrome is blocked in this sandbox, per the orchestrator's note.
