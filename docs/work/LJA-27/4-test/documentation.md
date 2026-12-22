# LJA-27 documentation

## Changed

- `docs/explanation/rationale.md`: added entries for decisions the diff introduced that the code alone does not explain — `FACE`'s `safe_center`/`overflow-y-auto`, the `data-card-overflow` marker, the `extraBack` slot moving Practice's missed-count line inside the card, the `compact` vs `short` variant split and the duplicate `AutoPlayToggle`, the side safe-area insets shared by `main` and the action bar, the action bar's `w-screen`/`calc(50% - 50vw)` full bleed with its inner aligning wrapper, and Talk's composer `min-h-11` and shorter placeholder.
- `CHANGELOG.md`: one line under Unreleased/Changed — the card-overflow and touch-target fixes change what a user sees. Ends `(LJA-27)`.
- `docs/architecture.md`: left alone. No folder gained or lost a responsibility; the diff is all inside files the Code map already covers.
- `docs/README.md`, `README.md`: left alone. No new page, task or setting.

## Evidence

- Every rationale claim: `git diff main...HEAD` on the listed files, read in full, matched against the bullet before writing it.
- `node scripts/check-docs.mjs` → `docs: ok (11 pages)`.
- CHANGELOG wording checked against the ticket's Goal and done-check text.

## Not verified

- Did not run the app or the verify flows; this pass only reads the diff and the two prior rounds' notes, as instructed.
