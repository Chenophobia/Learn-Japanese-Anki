---
type: reference
title: Configuration
sources:
  - src/server/main.ts
  - src/server/db/connect.ts
  - src/server/talk.ts
  - src/server/whisper.ts
  - src/server/voicevox.ts
  - scripts/
  - tools/verify/lib/harness.mjs
  - .env.example
  - Dockerfile
---

# Configuration

Every setting is an environment variable. Docker reads them from `.env` beside `docker-compose.yml`.

## The app

| Variable | Default | Meaning |
| --- | --- | --- |
| `DATA_DIR` | `./data` | Folder that holds `app.db`. The Docker image sets `/app/data`. |
| `PORT` | `3001` | Port the server listens on. |
| `HOST` | `0.0.0.0` | Address the server binds to. |
| `CLIENT_DIR` | `build/client` | Folder with the built client. |
| `NODE_ENV` | unset | `production` in the Docker image. It turns on the `Secure` flag of the session cookie. |
| `ERROR_DSN` | unset | A Sentry-compatible address. When set, unexpected server errors are posted there. |
| `SESSION_SECRET` | `changeme` in `.env.example` | Not read by the app. Sessions are random ids looked up on the server. |

An error report holds the error, its stack, the request method and the path. It holds no query string, headers, cookies or body.

## Talk

| Variable | Default | Meaning |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | unset | Turns Talk on. Read by the `@anthropic-ai/sdk` client itself, not by this app's own config. Unset, `/talk` offers no starters and the server makes no outbound request. |
| `CLAUDE_MODEL` | `claude-haiku-5-5` | Model the Talk partner uses. |
| `TALK_DAILY_TURNS` | `200` | Lines a user may send in Talk per UTC day, counted in memory. |
| `ANTHROPIC_BASE_URL` | unset | Read by the SDK itself. Tests and the `talk.mjs` browser flow set it to point at a stand-in Claude server instead of the real API. |
| `WHISPER_URL` | unset | Address of a whisper.cpp `whisper-server`, without a trailing path. Turns on the microphone button. Unset, `/talk` shows no microphone and `/api/talk/transcribe` answers 404. |
| `VOICEVOX_URL` | unset | Turns on speech in `/talk`. Read directly by the server, with no fallback address: unset, `/talk` shows no sound controls and makes no speech request. `npm run audio` below falls back to `http://127.0.0.1:50021` when this is unset. |
| `VOICEVOX_SPEAKER` | `2` | Speaker id Talk's speech uses: the same variable and default `npm run audio` reads below. |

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
