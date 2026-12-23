---
type: runbook
title: Runbook
sources:
  - deploy/
  - Dockerfile
  - docker-compose.yml
  - .github/workflows/ci.yml
  - src/server/db/connect.ts
  - src/server/auth/origin.ts
  - src/server/call.ts
  - src/shared/call.ts
---

# Runbook

## Overview

The app is one Docker container named `learn-japanese`, published on `127.0.0.1:3001` on a Mac mini. All state is the file `data/app.db`, mounted into the container at `/app/data`. Removing or rebuilding the container never touches `data/`.

A request travels this way:

```text
Browser --HTTPS--> Cloudflare --Tunnel--> cloudflared on the host
        --> nginx on the host --> 127.0.0.1:3001 (the container)
```

Cloudflare ends TLS. The hops on the host are plain HTTP on localhost. The tunnel and nginx settings live on the host, not in this repository. The tunnel's ingress rule for the app points at the port nginx listens on, above the catch-all rule.

On the host, run every command from the folder that holds `deploy/`, `data/` and `.env`. Each Compose command for the deployed app names `deploy/compose.yml`, so it never builds that folder's checkout. Without `-f`, Compose reads `docker-compose.yml` and builds the checkout in that folder, which can be older than the deployed app.

## Dependencies

- Docker with Compose on the host
- The image `ghcr.io/chenophobia/learn-japanese-anki`, built by CI
- `cloudflared` and nginx on the host, for the public address
- An error tracker that accepts Sentry reports, only when `ERROR_DSN` is set
- An OpenAI key with credit, only for Talk

## Settings and secrets

Settings are in `.env` on the host, in the folder above `deploy/`. `deploy/compose.yml` reads it from there. `.env` is not in git. The names are in [Configuration](reference/configuration.md).

The secrets are `OPENAI_API_KEY`, the key inside `ERROR_DSN` and the tunnel credentials under `~/.cloudflared/` on the host. If you logged in to `ghcr.io`, Docker also keeps that token on the host. Passwords are stored as Argon2 hashes in `app.db`.

To turn on Talk, set `OPENAI_API_KEY` in `.env`, then run `docker compose -f deploy/compose.yml up -d`.

## Run locally

```sh
npm ci
npm run build
npm start
```

The app answers on port 3001 and keeps its database in `./data`.

## Deploy

CI checks every pull request into `main`: the gates, the documentation check and the browser drive, which builds the client itself, plus a build of the `linux/arm64` image. A push to `main` does not run those checks again. It builds the image and pushes it to the registry as `latest` and as a `sha-` tag. Then it deletes older images from the registry. It keeps `latest` and the four newest images before it, the ones a rollback can use, and removes the untagged parts of each image it deletes. A Dependabot update that merged by itself starts no run, so it goes live with the next push to `main`, or sooner if the CI workflow is started by hand.

On the host, a launchd agent runs `deploy/update.sh` every five minutes. The script pulls the image and restarts the container only when the image changed. It writes each deploy and each failure to `deploy/update.log`.

The host must be able to pull the image. If the package is not public, first run `docker login ghcr.io` with a token that has the `read:packages` scope.

To set this up on a new host, from the repository root:

```sh
mkdir -p data
cp .env.example .env
docker compose -f deploy/compose.yml up -d
sed "s|__REPO__|$PWD|g" deploy/com.chenophobia.learn-japanese.update.plist > ~/Library/LaunchAgents/com.chenophobia.learn-japanese.update.plist
```

Create `data/` yourself before the first start. The container runs as root, and a folder Compose creates is owned by root. Then start the agent, with the second command in [Stop and start the update agent](#stop-and-start-the-update-agent).

To build on the host on purpose, first stop the agent, or it puts the registry image back. This command replaces the deployed image with whatever code is in that checkout, and that code runs on the live database. A `run` command in a guide still uses the registry image, not this build.

```sh
docker compose up -d --build
```

### Stop and start the update agent

A run of the agent also starts a stopped container. Stop the agent before you stop the app, and start it when you are done. Until then, nothing deploys.

Stop it:

```sh
launchctl bootout gui/$(id -u)/com.chenophobia.learn-japanese.update
```

Start it:

```sh
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.chenophobia.learn-japanese.update.plist
```

## Roll back

1. Stop the agent, so that it does not pull `latest` again. Use the first command in [Stop and start the update agent](#stop-and-start-the-update-agent).
1. In `deploy/compose.yml`, change `image:` to an earlier `sha-` tag. The registry keeps only the four images before `latest`. A deleted image can be restored for 30 days, from the Deleted view of the package's versions on GitHub.
1. Start that image.

   ```sh
   docker compose -f deploy/compose.yml up -d
   ```

## Back up and restore

Stop the container, copy the one file, start the container. The database runs in rollback-journal mode, so there are no `-wal` or `-shm` files to copy.

[Stop the update agent](#stop-and-start-the-update-agent) first, and start it again afterwards.

```sh
docker compose -f deploy/compose.yml stop app
cp data/app.db <backup-folder>/
docker compose -f deploy/compose.yml start app
```

To restore, stop the agent and the container, copy the file back to `data/app.db`, then start both.

## Logs

```sh
docker compose -f deploy/compose.yml logs -f app
```

Deploys and failed pulls are in `deploy/update.log`.

## Known failures

### A second process on the database

- **Symptom:** a request or a script fails with `SQLITE_BUSY`.
- **Check:** a script or a `sqlite3` shell is open on `data/app.db` while the app runs.
- **Fix:** close it. To read the database while the app is up, open it read-only and immutable, which takes no locks.

```sh
sqlite3 'file:data/app.db?immutable=1' 'select count(*) from users;'
```

### An account that was never created

- **Symptom:** a new user cannot sign in, though the create command seemed to succeed.
- **Check:** the output of the command has no `Created user` line.
- **Fix:** run [Create a user](how-to/create-a-user.md) again and read the output, not the exit code.

### A Talk call that does not connect

- **Symptom:** pressing Call shows that calls are not set up, that there is no credit, or that the call could not connect.
- **Check:** run `docker compose -f deploy/compose.yml logs app` and look for lines that start with `talk:`. A missing key leaves no line. Neither does a browser that cannot gather its network addresses within 10 seconds, which shows that the call could not connect.
- **Fix:** set a valid `OPENAI_API_KEY` or try again later. For no credit, add credit or raise the spend or usage limit that the error code names. If no line appears for a call that could not connect, check the network of the device that calls.

### Every sign-in answers 403

- **Symptom:** nobody can sign in through the public address, and `/api/login` answers 403.
- **Check:** the proxy in front of the app does not pass the public host name on in `Host`. nginx does not by default.
- **Fix:** add `proxy_set_header Host $host;` to the app's `location` block in nginx, then reload nginx. [Why](explanation/rationale.md#auth).

### A curriculum edit that changes nothing

- **Symptom:** an added or edited card, or a new daily cap, under `src/server/seed/` does not show in the deployed app.
- **Check:** the database already has chapters. The seed only loads into an empty database.
- **Fix:** follow [Rebuild the curriculum](how-to/rebuild-the-curriculum.md). It destroys all study progress.
