# A page that was left open moves to the new version by itself

Version: fix
Preview: /talk
Short name: Open pages update themselves
In one sentence: A page you left open notices that a new version has gone live and loads it by itself, instead of showing "Loading…" for ever.

## Goal
Somebody who comes back to a page they opened before an update gets the new version without knowing that they have to reload, and no page ever shows "Loading…" without an end.

## Done-check (must be able to pass or fail)
On the running app, signed in:
1. A page is open and the server then runs another version of the app. When the page comes to the front again, or when the user goes to another page of the app, the new version is loaded within three seconds, at the address the user is on or was going to. The user presses nothing extra.
2. This never cuts off a call in Talk (connecting or live), a card in Study whose answer is already shown, a rating that is still being sent, or a running practice round. It then happens as soon as that is over, or at the next change of page.
3. There is no loop: for one new version the page loads itself at most once. If it still finds a difference after that, it carries on as it is.
4. When the version is the same, nothing is reloaded, and a page that nobody touches does not ask the server for the version more than once a minute.
5. A GET to an address under `/api/` that the app does not have answers 404, signed in or signed out. It never answers with the app's page and never leads to the login page.
6. When a page's data cannot be loaded (the address is gone, the server answers with an error, there is no network, or the answer is not what the page expects), the page shows one plain line that it could not load and a "Try again" button, in place of "Loading…". This holds for Map, Study, Practice and Stats. An answer of 401 still leads to the login page as today.
7. The line and the button fit at 320x568, 390x844, 844x390, 820x1180 and 1180x820 in both themes, and the button is at least 44 by 44 px.
8. `node tools/verify/drive.mjs all` passes.

## Proof wanted
- `npm run gates` output, green.
- Server tests for point 5, signed in and signed out.
- A browser check that covers points 1 to 4 with a server that reports another version than the open page, and point 6 with an address that answers 404 and one that answers with a web page.
- Screenshots of the line with the button at 390x844 and 1180x820.

## Known
- Found on 2026-12-23 at the owner's first own call. An iPhone still had the app open from before LJA-29. Its old Talk page asked four times for `/api/talk/config`, an address that LJA-29 removed, and showed "Loading…" for ever. A fresh load of the app put it right.
- Why it never ended: a GET to an unknown address under `/api/` falls through to the app's page and answers 200 with HTML. `readJson` then throws, `useAuthedJson` has no path for that, and its value stays `null`, which the pages draw as "Loading…".
- The app's page is already sent with `cache-control: no-store`, and its scripts have the version in their names. So a plain reload is enough to get the new version; nothing has to be cleared.
- An app on an iPhone's home screen, and a tab in Safari, stay in memory for days and come back without loading anything. Coming to the front is the moment that matters. The shell already has a signal for it that pages use to load their data again (`src/client/shell/Shell.tsx`, `revalidate-bus.ts`), and it already holds back while a rating is on its way or an answer is shown (`revalidation-flags.ts`).
- A page that was opened before this ticket is live cannot learn this. It needs one last reload by hand.

## Limits of this ticket
- No service worker and no new dependency.
- No change to the database, and no change to the `scripts` section of `package.json`.
- The words "Connecting…" and the waiting for the microphone in Talk belong to another ticket; leave them alone.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/LJA-33`. Do not push.
