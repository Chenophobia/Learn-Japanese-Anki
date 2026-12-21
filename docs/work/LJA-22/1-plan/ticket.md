# Talk tab: a short review when the talk ends

Depends on: LJA-19

## Goal
When the user ends a talk they get a short review in English of what to fix and which new words came up, so mistakes are not corrected mid-conversation but are not lost either.

## Done-check (must be able to pass or fail)
On the running app, signed in, with Claude replaced by a stand-in server:
1. During a talk with at least two lines from the user, an "End and review" button is shown. With fewer it is disabled.
2. Pressing it ends the talk (no more lines can be sent) and shows a review under the conversation: up to three corrections, each with what the user wrote, the corrected Japanese and one English sentence saying why; then up to five new words the partner used that are not among the user's learned cards, each with its reading and English meaning; then one encouraging sentence.
3. If there is nothing to correct, the review says so plainly instead of inventing corrections.
4. The review is asked for in one request, separate from the conversation requests, and the answer is checked on the server against a fixed shape before anything is sent to the browser. An answer that does not fit, an error or a refusal shows a one-line message and a Retry button.
5. The review request counts as one line toward the daily limit from LJA-19.
6. "New talk" clears the review with the conversation. Nothing is written to the database.
7. Signed out, the endpoint answers 401. Its responses are `Cache-Control: no-store`. It follows the same origin rule as the app's other writing requests.

## Proof wanted
- `npm run gates` output, green.
- Tests for the endpoint against a stand-in Claude server started inside the test: a good answer, an answer of the wrong shape, an error, and step 5.
- An addition to `tools/verify/flows/talk.mjs`, passing in `node tools/verify/drive.mjs all`: a talk of two lines is ended and the stand-in's review is shown; a second run shows the nothing-to-correct case. Screenshots of both at desktop width and 320 px.
- The report says that no real Claude request was made.

## Known
- Ask for the fixed shape with the Claude API's structured output setting (`output_config.format` with a JSON schema), not by asking for JSON in words, and use the same model setting and SDK as LJA-19. The server still parses the answer with its own schema.
- The learned-card list is the same one LJA-19 builds.
- Speech and the microphone may or may not be merged when this is built. The review is text only and must not depend on either.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`.
- Do not touch `deploy/`, the Dockerfile's runtime layout, or anything under `data/`.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
