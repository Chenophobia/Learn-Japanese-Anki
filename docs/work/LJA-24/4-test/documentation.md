# LJA-24 documentation

## Changed

- `CHANGELOG.md`: added one line under Unreleased/Changed — the fix changes what a user sees (buttons always reachable, card fills/shrinks), ending `(LJA-24)`.
- `docs/explanation/rationale.md`: added five bullets to Look and feel — `h-dvh` over `vh`, why the action bar keeps both `mt-auto` and `sticky bottom-0`, the grid-item/explicit-height rule, and why glyph sizes use `clamp(dvh)` with the old Tailwind class kept alongside it. These are reasons code with no comments cannot carry, and a later edit to this chain could undo by accident.
- `docs/architecture.md`: left alone. The change rewires layout inside `src/client/`, already named as one folder with one responsibility there; no folder, process or cross-cutting concern changed.
- `docs/README.md`: left alone. No new page.

## Evidence

- CHANGELOG line: read `tickets/ready/LJA-24.md` and `docs/work/LJA-24/3-build/report.md` for the user-visible behaviour; matched the existing LJA-23 line's shape.
- Rationale bullets: read the actual diff (`git diff main...HEAD` on `Shell.tsx`, `BottomActionBar.tsx`, `CardStack.tsx`, `StudyCard.tsx`, `Study.tsx`, `Practice.tsx`) and the build report's six bug-fix rounds, which name each mechanism (stretch vs. percentage, `dvh` vs `vh`, sticky-in-a-bounded-container, class-kept-for-selectors) directly.
- `node scripts/check-docs.mjs` → `docs: ok (11 pages)`.

## Not verified

- Whether the shipped layout actually renders as these bullets describe on a real device — that is the orchestrator's out-of-sandbox `verify-learn-japanese` run, not something this pass re-renders.
