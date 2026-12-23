# LJA-33 design

## Found
- An unknown GET under `/api/` falls through to `sendIndex` (200 HTML, or 303 to login when signed out).
- Map and Stats use `useAuthedJson`, Study and Practice each repeat it. None has a failure path, so any bad answer leaves "Loading…".
- Nothing compares versions. The built asset names change with every client build and the page is `no-store`.

## Shapes for "is there a newer version"
- A. `GET /api/version` plus a version written into the page: a new route, a placeholder, a schema, a second notion of version.
- B. The page fetches `/` and compares the `/assets/` names with its own. No server change. **Chosen.**

## Shapes for "not now"
- A. A subscribe/notify registry of holds. B. The existing flags plus a short local timer, only while an update waits. **Chosen: B.**
- One module outside React, `shell/update.ts`: listens to `popstate`, `visibilitychange`, `pageshow`. No interval asks the server.
- Busy: rating in flight, answer shown, practice deck running, call open (until its close has finished).
- After waiting it asks once more, so it never reloads into a dead network.
- `sessionStorage` keeps the version it last reloaded for: at most one reload per version.

## Failed loads
- `useAuthedJson` returns `{ data, failed, load }`, with a time limit on the request. One `PageStatus` draws "Loading…" or the line and "Try again".
- Data already on screen stays when a later reload fails.

## Removed or simplified
- Study's and Practice's own copies of the fetch/401/parse code go; all four pages use `useAuthedJson`.
- The four "Loading…" paragraphs become `PageStatus`.
- Practice's four setter callbacks become one `change`, once loading moves out of the component that runs the round.
- Server: the GET route `if` chain becomes a table, which makes the `/api/` 404 one line; repeated plain 404 code uses `sendText`.

## Files
`server/http/app.ts`; `client/shell/{update,useAuthedJson,revalidation-flags→activity-flags,Shell}`, `client/components/PageStatus.tsx`,
`client/pages/{Map,Study,Practice,Stats}`, `client/call/liveCall.ts`, `client/audio/manifest.ts`, `main.tsx`,
`test/server/http/app.test.ts`, `tools/verify/flows/update.mjs`.

## Risks
- "A running practice round" is read as any round on screen, so `/practice` updates at the next change of page.
- LJA-34 changes Talk at the same time; the edit to `liveCall.ts` stays small.
