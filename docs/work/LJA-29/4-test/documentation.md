# LJA-29 documentation

## Changed

- `docs/architecture.md`: OpenAI replaces the app's Anthropic, Whisper and VOICEVOX services. VOICEVOX serves `npm run audio` only.
- `docs/reference/configuration.md`: `OPENAI_API_KEY` and `OPENAI_BASE_URL` replace the old Talk settings.
- `docs/runbook.md`: the new secret, how to turn Talk on, a call that does not connect, and the two call files in `sources`.
- `CHANGELOG.md`: one line under Unreleased.
- After the merge with `main`, the affected pages were reread. Only the runbook's `sources` needed a change.
- `README.md`, `docs/README.md`, `CLAUDE.md`: no change needed.

## Evidence

- Services, sound path, Talk reasons: `src/server/call.ts`, `src/client/call/liveCall.ts`, `src/shared/call.ts`.
- Settings: a search of `src/`, `scripts/`, `tools/` and `test/` for `process.env` matches the configuration page.
- Compose reads the same `.env` both ways: `deploy/compose.yml`, `docker-compose.yml`.
- Stand-in address: `test/server/http/call.test.ts`, `tools/verify/lib/call.mjs`.
- `node --experimental-strip-types --test` on the three `call.test.ts` files: 25 pass, 0 fail.
- `node scripts/check-docs.mjs`: `docs: ok (11 pages)`.

## Not verified

- No `docker compose` command was run: they act on the live deployment.
- The runbook's `docker compose logs` commands use the root compose file, not `deploy/compose.yml`, so the project name may differ.
- The $0.05 a minute price (from `.env.example` and the ticket) and all of OpenAI's behaviour: no real request was made.
- Browser flows and gates: not run here; only Markdown changed.
- Outside this change: the rationale's CI section mentions pushes straight to `main`, which `CLAUDE.md` forbids.
