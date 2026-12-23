# LJA-29 design

## Found
- Old Talk: 6 endpoints, `server/{talk,whisper}.ts`, `shared/talk.ts`, a 1045-line page, a speech queue, Claude/Whisper/VOICEVOX stand-ins. `Shell({fullHeight})` serves only `/talk`.
- OpenAI's pages were unreadable here (WebFetch not granted). Shapes come from the types in the official `openai@7.82.1` package
  (downloaded to the temp folder only): `POST /v1/live/sessions` takes JSON `{session, transport:{type:"webrtc",sdp}}`, returns `{session:{id}, transport}`.
- Events: `session.started`, `session.close`/`session.closed{reason}`, `session.{input,output}_transcript.delta`,
  `session.delegation.created{delegation:{id}}`, `session.instructions.append{content,delegation_id}`, `error{error:{code}}`.

## Shapes considered
1. Call logic in the page as hooks and refs. Rejected: hang up, unmount, sign out, limits and failures would each tear down on their own.
2. A plain controller owns every browser resource, has one idempotent `end(reason)`, and publishes one `CallState` union. The page only draws it. **Chosen.**
3. The `openai` SDK on server or client. Rejected: no new dependency; it is one POST and a data channel.

## Chosen
- `shared/call.ts`: schemas, `CallState`, `CallEnd`, time limits as pure functions.
- `server/call.ts`: builds the session (instructions cut by UTF-8 bytes, since tokens never outnumber bytes; newest words kept), posts it,
  returns `answer | no-key | no-credit | unavailable`. `POST /api/talk/call` `{sdp}` -> `{sdp}`; `OPENAI_BASE_URL` points it at a stand-in.
- `client/call/liveCall.ts`: the controller. Sign out awaits `endActiveCall()`; unmount and `pagehide` end it.
- No config endpoint: a missing key is reported when Call is pressed.

## Removed or simplified
- Endpoints `talk/{config,start,reply,transcribe,review,speech}`; topics, chat, hold to talk, review, NDJSON stream, sentence splitter.
- `server/{talk,whisper}.ts`, `shared/talk.ts`, `audio/talkSpeech.ts`, their tests, stand-ins and browser checks, `@anthropic-ai/sdk`.
- `Shell`'s `fullHeight` branch, `player.ts`'s `onEnded`, the daily turn counter, four settings.
- `voicevox.ts` moves from `server/` to `scripts/audio/`: only the card recordings use it now.

## Files
The above, `http/app.ts`, `App.tsx`, `pages/Talk.tsx`, `Header.tsx`, `.env.example`, `rationale.md`, `tools/verify/{flows,lib}`.

## Risks
- No real OpenAI call can be made; a wrong field shows up only live. Upstream status and code are logged to find it.
- `harema` is not in the package's named voices (the type also allows any string); the ticket's word is used.
- Headless WebRTC between two pages may need mDNS host hiding turned off in the test browser.
- A tab closed outright may not flush `session.close`; the service then drops the call as a lost connection.
