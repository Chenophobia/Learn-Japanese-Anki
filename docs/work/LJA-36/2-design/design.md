# LJA-36 design

## Found
- `requestListener` (server/http/app.ts) sees every answer, including the 500 path. `handle` routes GETs by a table and POSTs by an if-chain.
- Four of the five pages show content when `useAuthedJson` has data. Talk shows it at once.
- Dockerfile sets `HOST=0.0.0.0`, preview.sh `127.0.0.1`. The container's port mapping needs the metrics port on `HOST`.

## Shapes considered
- Counting inside each handler: many call sites, easy to miss one. Rejected.
- One table of `metric{labels}` keys, all 0 at start, fed by one `finish` hook and one message route. Chosen.
- Part from the response's content type, or from a method+path table. Table chosen: fixed list, pure function.

## Chosen
- `server/numbers.ts`: `createNumbers(version)` holds the table; `partOf(method, path)`.
- `server/http/metrics.ts`: second server, only with a valid `METRICS_PORT`, only `GET /metrics`, on `HOST` or 127.0.0.1 when unset. A listen error is logged and the app runs on.
- `shared/numbers.ts`: page list, `pageOf(path)`, strict message schema (`page` with 0..600 s, or `fault`). Made-up words are refused, not mapped to `other`.
- `POST /api/numbers`: same origin, signed in, schema. Not counted as a request, so a refused message changes no count at all.
- `client/shell/numbers.ts`: one report per full load when content shows (dropped after a move inside the app), uncaught errors and rejections, nothing on `/login`, failures swallowed.

## Removed or simplified
- The POST if-chain in app.ts becomes a route table like the GET one.

## Files
server/numbers.ts, server/http/metrics.ts, server/http/app.ts, server/main.ts, shared/numbers.ts, client/shell/numbers.ts,
client/shell/useAuthedJson.ts, client/pages/Talk.tsx, client/main.tsx, tests, tools/verify/flows/numbers.mjs, rationale.md.

## Risks
- A fault loop in a signed-in browser sends one message per fault. Accepted: signed-in only.
- The browser flow starts its own server with `METRICS_PORT`; it cannot run inside the sandbox.

## Method
- Design made alone: this run refuses the design skills that start agents.
