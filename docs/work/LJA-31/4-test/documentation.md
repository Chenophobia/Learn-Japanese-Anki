# LJA-31 documentation

## Changed
- `docs/reference/configuration.md`: states the 30 minute and 2 minute call limits (done-check 6); `src/shared/call.ts` added to sources.
- `docs/README.md`: the Configuration row now mentions the call limits.
- `docs/runbook.md`, Talk known failure: no credit includes a reached spend or usage limit; the 10 second address gathering leaves no log line; the log command names `deploy/compose.yml`, as the Overview requires.
- `CHANGELOG.md`: one line under Unreleased, Fixed.
- `docs/explanation/rationale.md`: unchanged by me. The builder's Talk entries match the code.
- `docs/architecture.md`, `README.md`: nothing they say became untrue.
- `CLAUDE.md`: no change needed.

## Evidence
- Call limits, "nobody speaks": `CALL_MINUTES`, `SILENCE_MINUTES`, `reachedLimit` in `src/shared/call.ts`; `heard()` in `liveCall.ts` counts both speakers.
- Spend and usage limits: `NO_CREDIT_CODES` in `src/shared/call.ts`; the code is logged by `failureOf` in `src/server/call.ts`.
- No log line for slow gathering: `connect()` and `endBroken()` in `liveCall.ts` end the call before the request is sent.
- Addresses sent, partner told to stop, stopped line: `liveCall.ts`, `POLICIES` in `src/server/call.ts`, `CALL_END_LINES`.
- `node scripts/check-docs.mjs`: `docs: ok (11 pages)`, exit 0.

## Not verified
- No real call to OpenAI, so that a real call now connects or that the partner stops is not shown.
- The spend and usage limit codes come from the ticket; the service's error page was not opened.
- The runbook's `docker compose` command was not run; only the path was resolved.
- No browser check run here: headless Chrome cannot start in this sandbox.
