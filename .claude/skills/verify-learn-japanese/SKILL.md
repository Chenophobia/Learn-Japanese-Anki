---
name: verify-learn-japanese
description: Verify the learn-japanese React app works end to end. Builds the client, starts a real server on a throwaway database with a real user, drives headless Chrome through each flow and saves screenshots and logs. Use before claiming any change to src/ is done, or when asked to prove a feature works.
---

# Verify learn-japanese

Everything runs from the repository root and uses only Node 22 built-ins and the Chrome DevTools protocol. Never run `npm install` for this skill.

## Run it

```
node tools/verify/drive.mjs all       # every flow
node tools/verify/drive.mjs <flow>    # one flow, by file name in tools/verify/flows/
```

Each run:

1. runs `npm run build`,
2. makes a temporary `DATA_DIR`, seeds it by creating the user `verify-user` / `verify-pass-123` with `npm run create-user`,
3. starts `src/server/main.ts` on a free port (never 3000, 3001, 3002 or 4400, which the Mac mini already uses),
4. starts headless Chrome on another free port,
5. runs each flow in its own tab with its own cookies (a separate browser context, so no flow starts signed in), logging to `.verify-evidence/<flow>.log` and saving `.verify-evidence/<flow>-<label>.png`,
6. stops Chrome and the server it started and deletes the temporary database.

It exits 0 only if every flow passed. On a failure it also writes `.verify-evidence/server-output.log`.

Chrome: `CHROME_BIN` if set, otherwise Google Chrome's default path on macOS, `/usr/bin/google-chrome` on Linux.

## Writing a flow

A flow is `tools/verify/flows/<name>.mjs` exporting `async function run(context)`. The context has:

| Field | What |
|---|---|
| `cdp` | A DevTools session on a fresh tab: `navigate(url)`, `evalExpr(js)`, `screenshot(path)`, `send(method, params)` |
| `log(line)` | Appends to the flow's log |
| `shot(label)` | Screenshot to `.verify-evidence/<name>-<label>.png` |
| `baseUrl` | The server, e.g. `http://127.0.0.1:53121` |
| `user` | `{ username, password }` of the seeded user |
| `dataDir` | The temporary data folder, for reading `app.db` read-only |
| `repoRoot` | The repository root |

Throw to fail. Drive the UI the way a user would: click real buttons, type into real fields, press real keys with `Input.dispatchKeyEvent`. Read state back from the DOM or from HTTP. `waitFor` from `tools/verify/lib/cdp.mjs` polls until a condition holds.

Flows share one server and one database and run in file-name order, so a flow must not depend on another flow's leftovers. A flow that needs a clean user creates its own with `runScript` from `tools/verify/lib/harness.mjs`.

## What it does not prove

- The Docker image. CI builds it on every pull request; `docker compose up -d --build` on the Mac mini is the real check.
- Safari and iOS rendering, the home-screen install and the status-bar colour.
