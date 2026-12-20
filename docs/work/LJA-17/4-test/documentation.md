# LJA-17 documentation report

## Changed
- `CHANGELOG.md`: amended the existing LJA-17 line (added under Unreleased/Changed by an earlier pass) to also say "Listening shows how many cards can be heard" — round 11 of the build report added that count line (`audibleLine` in `Practice.tsx`) after the CHANGELOG line was first written, so the line was stale by one detail. Still one line for the ticket, per `docs-standard.json`'s changelog rule.
- `docs/explanation/rationale.md`: no change. Its "Listening" section (English-from-brackets parsing, whole-learned-set eligibility/distractors, no request/no stored score) still matches `src/shared/listening.ts` read in full this pass.
- `docs/architecture.md`: no change. No new top-level folder; `src/client/` and `src/shared/` rows already cover the new files, and `git log` shows this page untouched by LJA-14/15/16 either.
- No new how-to or reference page: this ticket adds an in-app mode, not an operator task or a setting. `docs/README.md` needs no new row.

## Evidence
- `git diff main...HEAD --stat` for the touched-file list; `git log --oneline -- docs/work/LJA-17/4-test/documentation.md CHANGELOG.md docs/explanation/rationale.md` to see an earlier pass had already written the CHANGELOG/rationale changes, then a later commit (`95fd007`, round 11) added the count line after that.
- Read `src/shared/listening.ts` in full: `englishAnswer`'s em-dash/parenthetical split and `listeningPool`'s whole-`allCards` eligibility match the rationale text exactly.
- `grep -n audibleLine src/client/pages/Practice.tsx`: confirms the rendered text is `"${count} card${count === 1 ? "" : "s"} can be heard"`, backing the CHANGELOG wording.
- `node scripts/check-docs.mjs` → `docs: ok (11 pages)`, both before and after the CHANGELOG edit.

## Not verified
- `npm run gates` was not re-run here; the build report records it green on the final commit and this pass touched no code.
- The browser verify flow (`tools/verify/drive.mjs`) was not run; headless Chrome is blocked in this sandbox.
