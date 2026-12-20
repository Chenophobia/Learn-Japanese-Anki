# LJA-16 documentation report

## Changed

- `CHANGELOG.md`: one line under Unreleased > Changed for the Best streak
  and Accuracy trend, ending `(LJA-16)`. Filed under `### Changed`, not
  `### Added` — `### Added` already exists under 2026-12-19 and
  `check-docs.mjs` rejects a repeated heading title in the file.
- `docs/explanation/rationale.md`: two bullets under Scheduling — accuracy
  counts the last 30 days with reviews, not the last 30 calendar days;
  and accuracy counts every review, unlike Retention, which excludes
  learning-step reviews. The existing streak bullet already matched the
  code (the build updated it).
- `docs/architecture.md`, `docs/README.md`: unchanged. The code map's
  `src/shared/` and `stats.ts` rows already cover the new file and the
  extended return value; no how-to or reference page was added.

## Evidence

- `src/server/stats.ts`, `src/shared/accuracy.ts`, `src/shared/api.ts`
  for the accuracy query and the full-history streak set.
- `docs/work/LJA-16/2-design/design.md`, `3-build/report.md` for why
  study days, not calendar days, were chosen.
- `node scripts/check-docs.mjs` exits 0 after the edits.

## Not verified

- The running Stats page (sandbox cannot start headless Chrome); the
  orchestrator's `drive.mjs all` run covers that.
