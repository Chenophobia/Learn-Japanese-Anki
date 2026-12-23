# LJA-33 build report

## Changed, and why
- Root cause: an unknown GET under `/api/` answered with the app's page (303 to login when signed out), and no page had a failure path. It now answers 404 JSON.
- `client/shell/update.ts`: on a page change or a return to the front it compares the `/assets/` names in `/` with its own, and reloads at the current address. It waits for a call, a rating, a shown Study answer or a practice deck; reloads at most once per version.
- Map, Study, Practice and Stats show "This page could not load." with "Try again" for 404, error, no network, wrong answer, or no answer in 15 s. A later failed refresh keeps what is on screen.

## Removed or simplified
- Study's and Practice's own fetch code; four "Loading…" paragraphs; Practice's four setter callbacks (now one `change`); the GET route `if` chain; two repeated plain 404 blocks.

## How proved
- `npm run gates`: ok, 1102 tests. The 404 test was committed first and failed (303 signed out, 200 signed in).
- `tools/verify/flows/update.mjs` covers done-checks 1-4, 6 and 7 against a built app with a simulated deploy. It failed on the old code; `drive.mjs all` passed 19 of 19 flows on the final code (`.verify-evidence/check-result-4.txt`).
- Pictures in `.verify-evidence/`: `before-loading-390x844.png`, `update-02-line-390x844-light.png`, `update-02-line-1180x820-light.png` (and dark).

## Gate failures
- Lint: Practice passed the complexity limit (17 of 15). Split into `Practice` (loads) and `PracticeSession` (runs).

## For the documentation writer
- Open pages now update themselves after a release that changes the client. Pages opened before this release need one last reload.
- A page that cannot load says so and offers "Try again". Unknown `/api/` addresses answer 404.

## Choices to know
- A practice round counts as running as soon as a card is dealt, so `/practice` updates at the next page change.
- A release that changes only the server does not reload pages: the asset names stay the same.
- After a call that held an update, the reload removes the "Call ended" summary almost at once.
- HEAD on the four known `/api/` addresses now runs their handler.

## Not verified
- A real iPhone or Safari. Coming to the front was simulated with events; a page restored from memory (`pageshow`) was not exercised.
- "At most once a minute" was watched for 5 s; the code has no timer that asks the server.
- If Practice's cards arrived before the version answer on a slow network, arriving at `/practice` would wait for the next page change. Not seen locally.
- The time limit on the audio manifest.
