# LJA-19: documentation

## Changed

- `docs/architecture.md`: added Talk's outbound call to the Context diagram, `talk.ts` to the
  code map, `src/shared/talk.ts` to the Validation line.
- `docs/explanation/rationale.md`: new Talk section — no-persistence, the NDJSON protocol, the
  two-endpoint split, discarding a cut-off reply, the in-memory daily counter.
- `docs/reference/configuration.md`: new Talk table (`ANTHROPIC_API_KEY`, `CLAUDE_MODEL`,
  `TALK_DAILY_TURNS`, `ANTHROPIC_BASE_URL`), `src/server/talk.ts` added to sources.
- `CHANGELOG.md`: one line under Unreleased > Changed for the new Talk tab, ending `(LJA-19)`.
  Used Changed, not Added, because `check-docs.mjs` forbids a repeated heading and `Added`
  already names the 2026-12-19 section.
- `README.md`, `docs/README.md`: untouched. No new how-to or reference page was created, and
  the existing config link already covers the new settings.

## Evidence

- `src/server/talk.ts`: env var names/defaults (`ANTHROPIC_API_KEY`, `CLAUDE_MODEL` default
  `claude-haiku-5-5`, `TALK_DAILY_TURNS` default 200), the NDJSON event shape, refusal/`max_tokens`
  handling, the in-memory per-user/UTC-day counter.
- `src/client/pages/Talk.tsx` `finish()`/`runStream()`: a non-`done` outcome never commits the
  partial reply into `turns`.
- `docs/work/LJA-19/2-design/design.md`: the client-held-state and NDJSON-vs-raw-SSE and
  two-endpoint choices, and their reasons.
- `src/shared/talk.ts`: the schemas the Validation line now names.
- `node scripts/check-docs.mjs`: exits 0 after the edits.

## Not verified

Did not run the app or `tools/verify`; this ticket's own build report already covers that. No
runtime behavior was checked here, only that the prose matches the code as read.
