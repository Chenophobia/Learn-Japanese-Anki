# LJA-25 documentation

## Changed

- `CHANGELOG.md`: already had one line under Unreleased, Changed, ending `(LJA-25)`, from an earlier pass. Reread against the current Talk.tsx and still true (bottom-pinned footer, self-scrolling log, drift-tolerant mic hold, no iOS zoom, icon-only End and review / New talk); left as is.
- `docs/explanation/rationale.md`: the Talk bullets (`VoiceCredit` ordering, the mic's pointer-capture and fixed width, the icon-only End and review / New talk) still match the code; left as is. The `Shell({ fullHeight })` bullet had gone stale: it claimed "every other route's `<main>` is unchanged", true when first written, but `git merge main` (note 10 of the build report) brought in LJA-24's own `h-dvh flex-col` / `flex-1 min-h-0 overflow-y-auto` frame for the default path too, so every route now shares that frame and only the dropped bottom padding is `fullHeight`-specific. Reworded to say that.
- `docs/architecture.md`: reread against the diff. Unchanged — the code map's `src/client/` row and every other line still hold; this change is a detail inside `Talk.tsx` and `Shell.tsx`, not a shift in what owns what.
- No new how-to or reference page: `fullHeight` is an internal `Shell` prop, not a setting or an operator task.
- `docs/README.md`: unchanged, no page added or removed.

## Evidence

- `git diff main...HEAD --stat` for the changed files; `git log --oneline --all --graph` and `git show main:docs/explanation/rationale.md` to see the `fullHeight` bullet did not exist on `main` and was added by this ticket before the merge.
- `src/client/shell/Shell.tsx` read in full: both the `fullHeight` and default branches now build `main` from `flex-1 min-h-0 overflow-y-auto` inside `flex h-dvh flex-col`; only the padding (`pt-4`/`px-4` vs `p-4`) and the default branch's `overflow-hidden` differ.
- `src/client/pages/Talk.tsx` read in full for the footer's element order and the mic button's `onPointerDown`/`onPointerUp`/`onPointerCancel`/`w-32`/`touch-none`/`selectstart` wiring, and the icon-only button markup (`sm:hidden` icon, `hidden sm:inline` label, `min-h-11 min-w-11`) — all still matches their rationale bullets.
- `node scripts/check-docs.mjs` exits 0 after the edit.

## Not verified

- The actual pixel math behind "need more room than a 320px-wide screen has" (report note 4 estimates it; no browser available in this sandbox to measure it directly).
- Whether the orchestrator's out-of-sandbox check still passes after this doc-only change.
