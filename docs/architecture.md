---
type: explanation
title: Architecture
sources:
  - src/
  - drizzle/
  - Dockerfile
---

# Architecture

## Purpose

A flashcard app for one fixed curriculum, JLPT N4, with FSRS scheduling per user. It is built to run as one process with one SQLite file, so that hosting it stays cheap and backing it up is one file copy.

## Context

```mermaid
flowchart LR
  learner[Learner in a browser] -->|HTTPS| edge[Cloudflare Tunnel and host nginx]
  edge -->|HTTP, port 3001| app[learn-japanese]
  operator[Operator on the host] -->|scripts, app stopped| db[(data/app.db)]
  app --> db
  app -.->|unexpected errors, optional| tracker[Error tracker]
  app -.->|opens Talk calls, optional| openai[OpenAI live API]
  learner <-.->|Talk sound over WebRTC| openai
  operator -.->|npm run audio| voicevox[VOICEVOX engine]
```

## Parts

```mermaid
flowchart LR
  client[React client, src/client] -->|JSON over /api| server[node:http server, src/server]
  client -.->|types and schemas| shared[src/shared]
  server -.-> shared
  server --> sqlite[(SQLite through Drizzle)]
  seed[Curriculum seed, src/server/seed] --> sqlite
```

## Code map

| Path | Responsible for |
| --- | --- |
| `src/server/main.ts` | Entry point. Starts the HTTP server. |
| `src/server/http/` | Routing, static files, cookies, error reporting. |
| `src/server/auth/` | Passwords, sessions, the sign-in guard, the same-origin check. |
| `src/server/db/` | The connection, the Drizzle schema and row helpers. |
| `src/server/seed/` | The curriculum: chapters, units and cards. |
| `src/server/queue.ts`, `scheduler.ts`, `stats.ts`, `practice.ts`, `progress.ts`, `call.ts` | What to study next, FSRS scheduling, statistics, practice decks, map progress, opening a Talk call with its partner's instructions. |
| `src/shared/` | Pure logic and the `zod/mini` schemas both sides use. |
| `src/client/` | The React app: `pages/`, `components/`, `shell/`, `audio/` and `call/`, which runs a Talk call in the browser. Vite builds it into `build/client`. |
| `scripts/` | Operator scripts, card recording in `audio/`, the gates and the documentation check. |
| `drizzle/` | The one migration the database opens with. |
| `tools/verify/` | The browser drive, one flow file per feature. |
| `deploy/` | The Compose file and the two scripts a release runs on the Mac mini. |
| `test/` | Tests, mirroring `src/`. |

## Rules the code cannot show

- Code carries no comments. Reasons live in [Why the code is the way it is](explanation/rationale.md).
- The schema and the migration in `drizzle/` do not change, because the live database opens with them.
- One process at a time touches `app.db`. Operator scripts run with the app stopped.
- Data from outside is `unknown` until a schema parses it. Shared schemas live in `src/shared/`.
- Days are UTC days. The daily cap on new cards and the streak both roll over at UTC midnight.
- `deploy/`, the Dockerfile's runtime layout and `data/` are off limits to agents.

## Cross-cutting concerns

- **Data:** one SQLite file in rollback-journal mode with `synchronous = FULL`, a five-second busy timeout and foreign keys on.
- **Sign-in:** a random 32-byte session id in an http-only cookie, looked up on the server. Every page except `/login` needs one.
- **Errors:** an unexpected server error is posted to `ERROR_DSN` when that is set. Nothing is sent otherwise.
- **Validation:** request bodies and responses are parsed with the schemas in `src/shared/api.ts`, `src/shared/cards.ts` and `src/shared/call.ts`.
- **Testing:** unit tests under `test/` use a migrated in-memory database from `test/support/test-db.ts`. The browser drive covers each feature on the running app.

## Deployment

One Docker container on a Mac mini, published on `127.0.0.1:3001`. CI builds an image for each version tag, and the release puts that image live on the host. A merge changes nothing there. The steps are in the [Runbook](runbook.md).

## Decisions

Decision records live in `docs/adr/`, one file per ticket. There are none. Earlier reasons are in [Why the code is the way it is](explanation/rationale.md).
