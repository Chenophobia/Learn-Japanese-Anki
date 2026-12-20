# LJA-19: Talk tab — design

## Found
No chat/streaming precedent exists. `app.ts` holds all HTTP handlers; business logic lives in
sibling `src/server/*.ts` files (`practice.ts`, `stats.ts`). `practiceCards()` already gives
"that user's learned cards" — Talk's known-word list reuses it, not a new query. DB schema is
frozen, so a talk and its daily count live outside it. `@anthropic-ai/sdk` (installed, 1.23.0)
really does expose `output_config.effort` and a `StopReason` including `"refusal"` and
`"max_tokens"`, matching the ticket's "Known" section exactly — no shimming needed.

## Shapes considered
- **Server keeps conversation state** (keyed by session) vs. **client holds it, resends each
  turn.** Chose client-held: the DB must stay untouched, the server must stay a single process
  with no new storage, and "the talk so far" is already a named part of the Claude request, so
  the client is the only place state needs to live. Server stays stateless per request except
  the in-memory per-user daily counter.
- **Raw SDK SSE events forwarded to the browser** vs. **a small NDJSON protocol of our own**
  (`{type:"delta"|"done"|"error"}`). Chose NDJSON: it lets the client tell a clean stream end
  from a refusal/max_tokens/upstream failure without parsing Anthropic's wire format twice, and
  keeps the client decoupled from the SDK.
- **One endpoint for open + reply** vs. **`/api/talk/start` and `/api/talk/reply`.** Chose two:
  "starting" (no user line, doesn't count against the daily cap) and "replying" (does) have
  different validation, and splitting them reads more plainly than a mode flag.

## Files touched
- `src/shared/talk.ts` (new): topics, turn/stream schemas, the two pure builders (instructions,
  learner note) — unit tested in `test/shared/`.
- `src/server/talk.ts` (new): known-word query, env-read config, in-memory daily counter,
  the streaming call to Claude.
- `src/server/http/app.ts`: three handlers + routes, sharing one stream-response helper.
- `src/client/pages/Talk.tsx` (new) + `Header.tsx`/`App.tsx` wiring.
- `tools/verify/flows/talk.mjs` (new) + a small stand-in Claude SSE server in
  `tools/verify/lib/`; `harness.mjs#startServer` gains an optional extra-env parameter so this
  flow can run its own app instance against the stand-in.
- `package.json`: add `@anthropic-ai/sdk` (the one dependency the ticket allows).

## Removed or simplified
Nothing existing to delete — this is a new tab with no prior version. Reused `practiceCards`
instead of a second query, and one streaming helper instead of duplicating it across start/reply.

## Risks
- Today's header already fits four links at 320px; a fifth ("Talk") narrows the margin further
  and is the main regression risk flagged in the ticket itself.
- The stand-in Claude server must reproduce the real Anthropic SSE event shape closely enough
  for the real SDK's parser to accept it; getting an event name wrong fails silently as a hang.
- Headless Chrome cannot run in this sandbox, so `talk.mjs` is written and reviewed but not
  executed here; the orchestrator's post-run check is the first real browser pass.
