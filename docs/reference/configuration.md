---
type: reference
title: Configuration
sources:
  - src/server/main.ts
  - src/server/db/connect.ts
  - src/server/call.ts
  - src/shared/call.ts
  - scripts/
  - tools/verify/lib/harness.mjs
  - .env.example
  - Dockerfile
  - deploy/compose.yml
---

# Configuration

Every setting is an environment variable. The deployed app reads them from `.env` in the folder above `deploy/`, as `deploy/compose.yml` says.

## The app

| Variable | Default | Meaning |
| --- | --- | --- |
| `DATA_DIR` | `./data` | Folder that holds `app.db`. The Docker image sets `/app/data`. |
| `PORT` | `3001` | Port the server listens on. |
| `HOST` | `0.0.0.0` | Address the server binds to. |
| `CLIENT_DIR` | `build/client` | Folder with the built client. |
| `NODE_ENV` | unset | `production` in the Docker image. It turns on the `Secure` flag of the session cookie. |
| `ERROR_DSN` | unset | A Sentry-compatible address. When set, unexpected server errors are posted there. |

An error report holds the error, its stack, the request method and the path. It holds no query string, headers, cookies or body.

## Talk

| Variable | Default | Meaning |
| --- | --- | --- |
| `OPENAI_API_KEY` | unset | Turns on Talk's voice calls, which OpenAI charges at $0.05 a minute. Unset or empty, pressing Call says calls are not set up, and the server sends nothing to OpenAI. |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Where the server opens a call. Tests and browser checks set it to point at a stand-in. |

A call ends after 30 minutes, or after 2 minutes in which nobody speaks. Neither limit is a setting.

## Operator scripts

| Variable | Used by | Meaning |
| --- | --- | --- |
| `CREATE_USER_USERNAME`, `CREATE_USER_PASSWORD` | `npm run create-user` | The account to create. |
| `SET_PASSWORD_USERNAME`, `SET_PASSWORD_PASSWORD` | `npm run set-password` | The account and its new password. |
| `RESEED_CONFIRM` | `npm run reseed` | Must be `yes`, or the script only prints what it would destroy. |
| `VOICEVOX_URL` | `npm run audio` | Address of the VOICEVOX engine. Default `http://127.0.0.1:50021`. |
| `VOICEVOX_SPEAKER` | `npm run audio` | Speaker id. Default `2`. |
| `VOICEVOX_SAMPLE_SPEAKERS` | `npm run audio` | Comma-separated speaker ids for sample clips. |

## Browser checks

| Variable | Used by | Meaning |
| --- | --- | --- |
| `CHROME_BIN` | `tools/verify/drive.mjs` | Path to Chrome or Chromium. |
| `VERIFY_BASE_URL` | `tools/verify/drive.mjs live` | Address of a deployed app to check without changing it. |
