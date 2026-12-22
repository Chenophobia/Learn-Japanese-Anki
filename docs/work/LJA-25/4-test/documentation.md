# LJA-25 documentation

## Changed

- `CHANGELOG.md`: added one line under Unreleased, Changed, ending `(LJA-25)`. The change alters what a user on a phone or iPad sees in Talk (bottom-pinned footer, self-scrolling log, drift-tolerant mic hold, no iOS zoom, icon-only End and review / New talk).
- `docs/explanation/rationale.md`: added four bullets. Three under Talk (`VoiceCredit` ordering, the mic's pointer-capture and fixed width, the icon-only End and review / New talk), one under Look and feel (`Shell({ fullHeight })`). CLAUDE.md requires reasons that cannot live in code as comments to live here; this change adds four such reasons that a later edit could undo by accident.
- `docs/architecture.md`: reread against the diff. Unchanged — the code map's `src/client/` row ("pages/, components/, shell/ and audio/") and every other line still hold; this change is a detail inside `Talk.tsx` and `Shell.tsx`, not a shift in what owns what.
- No new how-to or reference page: `fullHeight` is an internal `Shell` prop, not a setting or an operator task.
- `docs/README.md`: unchanged, no page added or removed.

## Evidence

- `git diff main...HEAD --stat` for the changed files.
- `src/client/shell/Shell.tsx`, `src/client/pages/Talk.tsx` read in full for the `fullHeight` branch, the footer's element order, and the mic button's `onPointerDown`/`onPointerUp`/`onPointerCancel`/`w-32` wiring.
- `grep -rn "VoiceCredit" src/client/` confirmed it is still the one component, shared with `useCardAudioPanel.tsx`.
- `docs/work/LJA-25/2-design/design.md` and `3-build/report.md` for the ticket's own reasoning (rejected alternatives, the 320px title-row math).
- `node scripts/check-docs.mjs` exits 0 after the edits.

## Not verified

- The actual pixel math behind "need more room than a 320px-wide screen has" (report note 4 estimates it; no browser available in this sandbox to measure it directly).
- Whether the orchestrator's out-of-sandbox check still passes after these are doc-only, non-code changes.
