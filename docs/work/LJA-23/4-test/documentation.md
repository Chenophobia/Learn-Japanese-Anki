# LJA-23 documentation

## Changed

- `CHANGELOG.md`: added one line under Unreleased/Changed for LJA-23 — the fix is user-visible (Sign out no longer runs off narrow phones, bigger touch targets, safe-area clearance).
- `docs/explanation/rationale.md`: added one line under Look and feel explaining why the header's background and its safe-area padding sit on different elements (`<header>` vs `<nav>`) — a reason the code itself can't show, and the kind of fact this page exists to hold.
- `docs/architecture.md`: left alone. No new top-level folder, cross-cutting concern or code-map entry; `tools/verify/` already reads "one flow file per feature", which still covers `responsive-shell.mjs`.
- `docs/README.md`, `README.md`, `docs/how-to/`, `docs/reference/`: left alone. No new end-user command or setting (confirmed in the build report's "For the docs writer" note).

## Evidence

- `git diff main...HEAD --stat` and the build report for the file list and behaviour.
- Read `src/client/shell/Header.tsx`, `ThemeToggle.tsx`, `index.html` diffs directly for the background/safe-area split and the breakpoint change.
- `grep` across `docs/` for `min-[360px]`, `h-9 w-9` and `Sign out`: only hits in `docs/work/` (other tickets' notes, out of scope) and `docs/archive/` (frozen, not checked).
- `node scripts/check-docs.mjs` exits 0 after the edits.

## Not verified

The live Chrome behaviour of the new `responsive-shell` flow itself (per the build report, unverifiable in this sandbox) — not a documentation claim, so it does not block this note.
