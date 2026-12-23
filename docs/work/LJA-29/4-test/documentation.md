# LJA-29 documentation

## Changed

- `docs/architecture.md`: OpenAI replaces the Anthropic, Whisper and VOICEVOX services of the app. VOICEVOX now serves `npm run audio` only. Code map, validation file and the schema rule follow the code.
- `docs/reference/configuration.md`: `OPENAI_API_KEY` and `OPENAI_BASE_URL` replace the old Talk settings. Sources drop the three deleted files.
- `docs/runbook.md`: adds the new secret, the dependency, how to turn Talk on, and the failure a call can show.
- `CHANGELOG.md`: one line under Unreleased.
- `docs/explanation/rationale.md`: not changed. Its new Talk section matches `server/call.ts` and `client/call/liveCall.ts`.
- `README.md`, `docs/README.md`: not changed. No page was added and neither says anything about Talk that is now false.
- `CLAUDE.md`: needs no change.

## Evidence

- Services and sound path: `src/server/call.ts`, `src/client/call/liveCall.ts`, `scripts/audio.ts`, `scripts/audio/generate.ts`.
- Settings, defaults, "not set up" and the `talk:` log lines: `openCall` and `failureOf` in `src/server/call.ts`; `CALL_END_LINES` in `src/shared/call.ts`.
- Stand-in use: `test/server/http/call.test.ts`, `tools/verify/lib/call.mjs`.
- $0.05 a minute: `.env.example` and the ticket.
- Compose reads `../.env`: `deploy/compose.yml`.
- `node scripts/check-docs.mjs`: `docs: ok (11 pages)`.
- `node --experimental-strip-types --test test/server/call.test.ts test/server/http/call.test.ts`: 17 pass, 0 fail.

## Not verified

- `docker compose -f deploy/compose.yml up -d` and `docker compose logs app` were not run: they act on the live deployment.
- The price, and everything OpenAI does: no real request was made (see the build report).
- The browser flows and the gates were not run here; only Markdown changed.
