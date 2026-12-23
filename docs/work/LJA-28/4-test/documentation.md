# LJA-28 documentation

## Changed
- `docs/reference/configuration.md`, `docs/README.md`: dropped `SESSION_SECRET` and the archive sentence (first pass). Reread against `.env.example`: nothing more to change.
- `docs/runbook.md`: added `ANTHROPIC_API_KEY` to the secrets, the image pull access, the tunnel rule's place and a "sign-in answers 403" failure. Widened the curriculum failure.
- `docs/how-to/create-a-user.md`, `reset-a-password.md`: added the username and password rules, and that a reset ends no session.
- `docs/how-to/rebuild-the-curriculum.md`: edited cards, daily caps and reordered units need it too. Added `docker compose build` first.
- `docs/README.md`: the rebuild row says when to use that page.
- `docs/explanation/rationale.md`: moved the nginx setting and the card edit hazard to the pages above. Removed "`SESSION_SECRET` is unused".
- `CHANGELOG.md`: left alone. The app's behaviour does not change. `CLAUDE.md`: no change needed.

## Evidence
- 403: `originAllowed` in `src/server/auth/origin.ts`; `rejectCrossOrigin` in `src/server/http/app.ts`.
- nginx setting and tunnel rule: `git show 64f0795:docs/archive/readme-before-the-standard.md`. Pull access: the same file.
- Account rules: `src/server/auth/credentials.ts`. Sessions: `session.ts`; `scripts/set-password.ts` changes only the hash.
- Curriculum: `src/server/seed/run.ts` and `sync-titles.ts`; `Dockerfile` copies the seed into the image.
- `docker compose run --help` lists `--build` as an option, so `run` alone is not asked to build.
- `node scripts/check-docs.mjs`: `docs: ok (11 pages)`.

## Not verified
- The host: its nginx, tunnel, `.env`, checkout and registry visibility were not read. `docker login ghcr.io` and `docker compose build` were not run.
- Gates and browser check not re-run: this pass touched only Markdown.
- For a person, older than this ticket: the how-tos use the root `docker-compose.yml`, the host runs `deploy/compose.yml`, which names the project `learn-japanese`.
  In a folder with another name, `docker compose stop` misses the live app, and the script then runs beside it on `app.db`. Check this before following a how-to.
- `scripts/check-docs.mjs` still suggests `docs/archive/` for stray pages; the ticket and this role leave it.
