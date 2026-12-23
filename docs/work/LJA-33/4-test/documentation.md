# LJA-33 documentation

## Changed
- `CHANGELOG.md`: one line under Unreleased, Fixed, because open pages now update themselves and a failed load shows a new line.
- `docs/explanation/rationale.md`: corrected two sentences in the new section. Asset names change with content, not with every build. A failed second ask after a wait does drop the waiting reload.
- `docs/architecture.md`: unchanged. Its parts, code map and rules stay true; the reasons for updates live in the rationale.
- No new how-to or reference page: the change adds no task and no setting. `README.md` and the runbook stay true.
- `CLAUDE.md`: no change needed.

## Evidence
- Reload triggers, waits, once per version: `src/client/shell/update.ts`.
- No asset names under `vite`: `vite.config.ts`, `src/client/index.html`.
- Practice round holds the reload: `src/client/pages/Practice.tsx` (`practiceRunning`).
- Try again on four pages: `src/client/components/PageStatus.tsx`, `src/client/shell/useAuthedJson.ts`, the pages in `src/client/pages/`.
- Names follow content: two runs of `npm run build` gave the same file names in `build/client/assets`.
- `/` is `no-store`, unknown `/api/` GET answers 404: `src/server/http/app.ts`; `test/server/http/app.test.ts` passed 47 of 47.
- Page opened before the release: `tickets/ready/LJA-33.md`, Known.
- `node scripts/check-docs.mjs` exits 0.

## Not verified
- No browser ran here, so reload and "Try again" behaviour comes from the code and the build report.
- A real iPhone or Safari.
