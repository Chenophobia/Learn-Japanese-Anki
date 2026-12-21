# Talk tab: a typed conversation with an N4-level partner

## Goal
A signed-in user can open a Talk tab, pick a topic and have a typed Japanese conversation with a partner that keeps to JLPT N4 and prefers the words the user has already learned.

## Done-check (must be able to pass or fail)
On the running app, signed in, with the Claude API replaced by a stand-in server:
1. The header shows a Talk entry after Map, Study, Practice and Stats. It opens `/talk`, with the page title "Talk", and is marked as the current page there. At a 320 px wide screen the header still fits on one line with nothing cut off, the theme toggle and Sign out included.
2. `/talk` offers six starters: Free talk, Introducing yourself, At a restaurant, Shopping, Asking the way, Weekend plans. Choosing one starts a talk and the partner speaks first.
3. The user types a line and sends it with Enter or a Send button. The line appears at once, and the partner's reply appears piece by piece as it arrives, not all at the end.
4. While a reply is arriving, sending is disabled and a Stop button ends the reply where it is.
5. The request the server makes to Claude carries: the fixed partner instructions; the topic; the user's known vocabulary and grammar (that user's learned cards, the same set Practice draws from; never another user's, never cards the user has not learned); and the talk so far. The model name comes from `CLAUDE_MODEL` and defaults to `claude-haiku-5-5`.
6. The partner instructions say, in substance: polite です/ます Japanese; N4 grammar and below; one or two short sentences; usually end with a question; prefer the known words and bring in at most one new word a turn; do not lecture on mistakes but repeat the user's sentence correctly inside the reply; if the user's line makes no sense, ask them to say it again; output plain Japanese only, with no romaji, English, lists, markup or emoji.
7. "New talk" clears the conversation and returns to the starters. Nothing about a talk is written to the database: `user_cards`, `review_logs` and every other table hold the same rows before and after.
8. A user may send at most `TALK_DAILY_TURNS` lines a day (default 200, counted in memory). Past that the server answers 429 and the page says the limit is reached for today.
9. The server refuses a talk longer than 60 lines or a line longer than 500 characters with 400, and sends Claude nothing.
10. With `ANTHROPIC_API_KEY` unset, `/talk` says the partner is not set up on this server, offers no starters, and the rest of the app works as before. The server makes no outbound request.
11. If Claude answers with an error, a refusal or a reply cut off by its length limit, the page shows a one-line message and a Retry button, and the half-reply is not kept in the talk.
12. Signed out, `/talk` goes to the sign-in page like the other pages and the talk endpoint answers 401. Its responses are `Cache-Control: no-store`. It follows the same origin rule as the app's other writing requests.
13. The key, the instructions and the known-word list never appear in anything sent to the browser.
14. Map, Study, Practice (Cards, Listening, Sentences) and Stats behave as before.

## Proof wanted
- `npm run gates` output, green.
- Unit tests for the piece that builds the instructions and the learner note: the points of step 6 are present, known words come only from that user's learned cards, and the same input gives the same text byte for byte.
- Tests for the endpoint against a stand-in Claude server started inside the test: steps 5, 8, 9, 10, 11 and 12, and that the reply is passed on as it arrives.
- A new flow `tools/verify/flows/talk.mjs`, passing in `node tools/verify/drive.mjs all`, with the stand-in Claude: a fresh user starts a talk, the partner opens, the user sends two lines and sees streamed replies, Stop works, New talk clears. Screenshots at desktop width and 320 px, of the starters, a talk in progress and the not-set-up state.
- The report says that no real Claude request was made.

## Known
- Use the official `@anthropic-ai/sdk` package for every Claude call, with streaming. It reads `ANTHROPIC_API_KEY` itself and honours `ANTHROPIC_BASE_URL`, which is how tests point it at a stand-in. It is the only new dependency this ticket may add.
- On `claude-haiku-5-5` adaptive thinking is on by default and the default effort is medium. Ask for low effort (`output_config.effort`); the wait before the first words matters more than depth here. Sampling settings such as temperature are rejected by this model, and so is prefilling the assistant turn. A refused request has no automatic fallback on this model.
- A response can end with stop reason `refusal` or `max_tokens`; both count as failures in step 11.
- The instructions and the learner note stay the same for a whole talk, so the API's automatic prompt caching makes later turns cheaper.
- The verify drive starts one app server for all flows. A flow that needs other settings (a stand-in's address, a fake key) may start a server of its own through the verify harness.
- The database schema and migration must not change, which is why a talk is kept only in the browser and the daily count only in memory.
- Later tickets add the partner's voice (LJA-20), the microphone (LJA-21) and a review after the talk (LJA-22). Leave room for them without building any part of them.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency other than `@anthropic-ai/sdk`.
- Do not change the `scripts` section of `package.json`; the orchestrator blocks any ticket that edits it.
- Never write a key, real or made up to look real, into any file. Tests use an obviously fake value set in the test's own environment.
- Do not touch `deploy/`, the Dockerfile's runtime layout, or anything under `data/`.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
