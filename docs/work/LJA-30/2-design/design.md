# LJA-30 design

## Found

- The root Compose file has `build: .`. Every command without `-f` resolves to a build of the host's checkout (`done-check-1-before.txt`).
- `deploy/update.sh` runs `up -d` every five minutes. `up -d` also starts a stopped container, not only one with a new image. So the job can start the app inside any guide that stops it. This goes further than the ticket says.
- `deploy/compose.yml` reads `../.env` and mounts `../data`, so settings and data sit in the folder above `deploy/`.
- The image ships `src/server/seed/`, so `exec app grep` shows the curriculum the running app holds.

## Shapes considered

1. Add `-f deploy/compose.yml` and repeat the agent commands in four guides. The launchd label holds the account name, which the ticket keeps off pages.
2. Add `-f deploy/compose.yml`. Put the agent's stop and start commands once in the runbook, and link each guide to them.
3. `export COMPOSE_FILE=deploy/compose.yml` once. A new shell loses it and falls back to the root file without a sign. That is the bug again.

Chosen: 2. Each command names its file in full, and each agent command exists once.

## Removed or simplified

- The `docker compose build` step leaves the curriculum guide.
- The `launchctl bootout` line moves out of Roll back, and the `bootstrap` line out of the setup block, into one section.
- `docker-compose.yml` leaves the `sources` of the how-to pages.

## Files

`docs/runbook.md`, the three pages in `docs/how-to/`, `docs/reference/configuration.md`, `docs/explanation/rationale.md`.

CLAUDE.md gives pages to the documentation writer. This ticket changes only pages, so the builder edits them.

## Risks

- A guide now has a last step an operator can forget. A forgotten agent stops deploys, so the step says so.
- The sandbox has no Docker daemon and no launchd access, so `run` and `launchctl` are not exercised here.
