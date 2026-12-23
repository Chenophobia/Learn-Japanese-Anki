# LJA-29 documentation

## Changed

First pass (`1bdd9ad`):

- `docs/architecture.md`: OpenAI replaces the app's Anthropic, Whisper and VOICEVOX services. VOICEVOX serves `npm run audio` only.
- `docs/reference/configuration.md`: `OPENAI_API_KEY` and `OPENAI_BASE_URL` replace the old Talk settings.
- `docs/runbook.md`: the new secret, the dependency, how to turn Talk on, and a call that does not connect.
- `CHANGELOG.md`: one line under Unreleased.

Second pass, after the merge with `main`:

- `docs/runbook.md`: `sources` now lists `src/server/call.ts` and `src/shared/call.ts`, whose messages and log lines it describes.
- Architecture, rationale and configuration are reread against the merged code. No statement needed to change.
- `README.md`, `docs/README.md`: unchanged. No page was added and neither says anything false about Talk. `CLAUDE.md`: no change needed.

## Evidence

- Services, sound path and Talk reasons: `src/server/call.ts`, `src/client/call/liveCall.ts`, `src/shared/call.ts`.
- Settings: a search of `src/`, `scripts/`, `tools/` and `test/` for `process.env` matches the configuration page.
- Compose reads the same `.env` both ways: `deploy/compose.yml`, `docker-compose.yml`.
- Five nav links and the scrolling `main`: `src/client/shell/Header.tsx`, `src/client/shell/Shell.tsx`.
- Stand-in address: `test/server/http/call.test.ts`, `tools/verify/lib/call.mjs`.
- `node --experimental-strip-types --test` on the three `call.test.ts` files: 25 pass, 0 fail.
- `node scripts/check-docs.mjs`: `docs: ok (11 pages)`.

## Not verified

- No `docker compose` command was run: they act on the live deployment.
- The runbook's `docker compose logs` commands use the root compose file, whose project name follows the folder name. `deploy/compose.yml` names its project `learn-japanese`.
- The $0.05 a minute price (from `.env.example` and the ticket) and everything OpenAI does: no real request was made.
- The browser flows and the gates were not run in this pass; only Markdown changed.
- Outside this change: the CI section of the rationale mentions pushes straight to `main`, which `CLAUDE.md` forbids.
