# Groundwork for the React rebuild

Done by hand before any ticket ran, because the orchestrator refuses tickets that touch gate files, `CLAUDE.md`, `.claude/`, `.github/` or `package.json` scripts. Everything below is on the branch before LJA-1.

## What changed

- The Achentic template's gates, copied unchanged: `scripts/gates.sh`, `scripts/no-comments.sh`, and the strict settings in `tsconfig.json`, `biome.json` and `knip.json`.
- Additions to those three files that a React app needs. None of them loosens a check:
  - `tsconfig.json`: `jsx: react-jsx`, the DOM libraries, `vite/client` types, and `scripts/` plus the two config files in `include`.
  - `biome.json`: lint `scripts/`, `tools/` and root `.ts` files too; parse Tailwind's CSS directives.
  - `knip.json`: the operator scripts as entry points; Tailwind as a dependency used only from CSS.
- The SvelteKit app removed. Its server logic (database, auth primitives, scheduler, queue, progress, stats, curriculum) moved to `src/server/` and `src/shared/` with a codemod that stripped comments and fixed imports; logic unchanged. Its 158 unit tests moved from vitest to `node --test` the same way; 158 of 158 pass.
- Strict-mode fixes the old code needed: guarded array access (`first`, `at`), one restructured function (`syncCurriculumTitles`, for the complexity gate), the control-character check in `safeNextPath` written without a regex, the two kana chapters built by one helper (for the duplication gate).
- A minimal server (`src/server/http/`) that serves the built client, paints the theme cookie into the first HTML, and caches hashed assets forever and everything else never. 9 tests.
- A React placeholder page, Vite and Tailwind config, `app.css` carried over.
- `tools/verify/drive.mjs`, a zero-dependency browser drive with one flow per file, and the `verify-learn-japanese` skill describing it.
- Dockerfile runtime stage: runs `src/server/main.ts` with type stripping and ships `src/server`, `src/shared`, `scripts`, `drizzle` and the built client. `deploy/` is untouched.
- CI: the gates, the build and the browser drive replace Prettier, ESLint, svelte-check and vitest. The image job is unchanged.
- Five tickets in `tickets/ready/`, LJA-1 to LJA-5.

## What was run

- `npm run gates`: ok.
- `node tools/verify/drive.mjs all` with Chromium: 1 of 1 flow passed.
- A database made by the SvelteKit code on `main` (one user, five reviews): the new server started on it with no curriculum warning, `set-password` changed that user's password, `create-user` added a second user, `reseed` without confirmation refused and printed the counts. 667 cards and 5 progress rows before and after; journal mode `delete`.
- The same with production dependencies only (`npm ci --omit=dev`) in the image's file layout.
- The new password code verified the password hash the SvelteKit code wrote for that user, and rejected a wrong password.

## What was not run

- `docker build`. The cloud machine this was done on could not reach the Debian package mirrors. CI builds the image on the pull request; `docker compose up -d --build` on the Mac mini is the real check.
- Signing in through a page: there is no sign-in page until LJA-1.
