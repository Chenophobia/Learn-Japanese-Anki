# LJA-26 documentation report

## Changed
- `docs/explanation/rationale.md`: added four entries for mechanisms the three later build
  rounds introduced that weren't yet written down: `StudyCard`'s `min-h-11` floor over its
  shrink-to-fit `min-h-0` (Study page section), the open topic picker's `max-h-28` scroll cap and
  the `short` custom variant that puts the mode switch, topic picker and Weak spots on one row
  below 500px tall (Practice section), and `BottomActionBar`'s explicit `z-10` backstop (Look and
  feel section, next to its existing `mt-auto`/`sticky` entry). The earlier two entries about the
  nav's `justify-between` row and the mobile "More options" menu, from the first build round,
  were already correct and left alone.
- `CHANGELOG.md`: left alone. Its existing Unreleased line ("every button, toggle and checkbox
  outside the Talk tab is now comfortable to tap...") already covers the later rounds' fixes —
  they make that promise hold on short/landscape screens, not a new user-visible behaviour.
- `docs/architecture.md`: left alone. The later rounds add no folder, rule or cross-cutting
  concern; they only resize and reflow existing components.
- `docs/README.md`: left alone. The change adds no new page or setting.

## Evidence
- `git log` and `git show --stat` on the three commits after the first documentation pass
  (9930fcf, 47b3a85, 9b24ca0) for what changed.
- Reading `src/client/components/StudyCard.tsx`, `TopicPicker.tsx`, `BottomActionBar.tsx` and
  `pages/Practice.tsx` as they stand on this branch, against `docs/explanation/rationale.md`'s
  existing entries, to confirm none of these four mechanisms were already written down.
- `node scripts/check-docs.mjs` exits 0 (11 pages) after the edits.

## Not verified
- The running app's visual result (the orchestrator's browser check runs outside this sandbox).
