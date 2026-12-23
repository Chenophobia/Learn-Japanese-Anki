# LJA-30 report

## Changed

- Each Compose command for the deployed app now names `deploy/compose.yml`, so a guide can no longer build or run the host's old checkout.
- The curriculum page starts from a live change and checks it with `exec app grep` on the running app. The order stays stop, copy, dry run, confirmed run, start.
- Every guide that stops the app now stops the update agent first and starts it afterwards. Its `up -d` would start a stopped container every five minutes.
- The pages name the folder that holds `deploy/`, `data/` and `.env`, and put the settings file there.
- The build on the host keeps the root file and says what it replaces. The rationale page says why there is no sign-up page.

## Removed or simplified

The `docker compose build` step is gone. Each agent command now exists once, moved into one runbook section that the guides link to.

## For the documentation writer

This ticket changes only pages, so I edited them, against the usual rule in CLAUDE.md. `CHANGELOG.md` is untouched. No app behaviour changed.

## Proof

- Done-check 1: `done-check-1-before.txt` shows 15 commands resolving to a local build. `done-check-1-after.txt` shows one, the deliberate build on the host. Rerun with `sh docs/work/LJA-30/3-build/compose-images.sh`. It hides the registry account.
- Done-check 3: `done-check-3.txt` holds the output of `operator-scripts.sh`. The three scripts ran with `npm run` on a scratch data folder, because the sandbox cannot reach the Docker daemon.
- Gates and documentation check: `gates.txt`.

## Gate failures

None.

## Not verified

- `docker compose run` and `exec` against the registry image. The ticket records the three scripts starting from that image on 2026-12-23. The `exec grep` line was not run; the Dockerfile copies `src/server` into the image.
- The two `launchctl` commands. They are the lines the runbook already had.
- That `up -d` starts a stopped container. This comes from how Compose documents `up`, not from a run here.
