# LJA-14 documentation report

## Changed

- `CHANGELOG.md`: one line under Unreleased/Changed — the topic picker replaces the kind filter, ending `(LJA-14)`. Alters what a signed-in user sees on Practice.
- `docs/explanation/rationale.md`: new "Practice" section. The asymmetry between a `?topics=` that resolves to nothing (falls back to All) and a live "None" choice (stays empty, no reload) is not visible from the code and a later change could make the two agree by accident.
- `docs/architecture.md`: left alone. Its code map entry for `practice.ts` ("practice decks") and its rules still hold; nothing in this change touches the schema, the process model or a validation boundary it describes.
- `docs/README.md`, `docs/reference/`, `docs/how-to/`: left alone. The change adds no operator task and no setting.
- `docs/archive/react-rebuild-feature-inventory.md`: left alone, per `scripts/docs-standard.json`'s ignore list; the build report already states what a reader needs to know.

## Evidence

- `git diff main...HEAD` and `docs/work/LJA-14/3-build/report.md` — what changed and the "documentation reader" note.
- `src/shared/practice-topics.ts:27-52` (`resolveTopicSelection`) and `test/shared/practice-topics.test.ts:73` — confirms the explicit-empty-falls-back-to-All behaviour.
- `src/client/pages/Practice.tsx` (`selectTopics`) — confirms a live "None" sets `selectedIds` to `[]` directly, bypassing `resolveTopicSelection`.
- `grep -rn "kind" docs/` (excluding `docs/work/` and `docs/archive/`) — no other checked page names the old kind filter.
- `node scripts/check-docs.mjs` — `docs: ok (11 pages)`.

## Not verified

Nothing beyond the code read for this report; no app was run.
