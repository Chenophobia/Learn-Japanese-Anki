# LJA-30 documentation

## Changed

The builder had already edited the pages. Four sentences were still wrong or incomplete.

- `docs/runbook.md`, Overview: the build on the host does not name `deploy/compose.yml`, so "each Compose command" now says "for the deployed app".
- `docs/runbook.md`, Deploy: `stop`, `start` and `exec` act on whatever container exists. Only `run` is sure to use the registry image after a build on the host.
- `docs/how-to/rebuild-the-curriculum.md`, If it fails: the restore now stops the update agent first. It may be running again by then.
- `docs/how-to/create-a-user.md`: the password is typed on the command line, so the claim that it stays out of shell history is gone. This was wrong before this ticket.
- `CHANGELOG.md`: no line, because nothing a user sees changes.
- `CLAUDE.md`: no change needed.

## Evidence

- Image per Compose file: `docker compose -f <file> config --images` on a scratch copy of both files. The deploy file gives the registry image, the root file a local build.
- `run`, `stop`, `start`, `exec`: `deploy/compose.yml` and `docker-compose.yml` share `container_name: learn-japanese`.
- The agent starts the app: `deploy/update.sh` runs `up -d`; the interval is in the plist.
- Password on the command line: the `-e CREATE_USER_PASSWORD=` line in the guide.
- Pages pass: `npm run docs` prints `docs: ok (11 pages)`.

## Not verified

- `run`, `exec`, `stop` and `start` against a Docker daemon, and both `launchctl` commands.
- That `up -d` starts a stopped container. This is Compose's documented behaviour.
- The reason for having no sign-up page. It rests on the ticket alone.
- The script output lines. They rest on the source and `3-build/done-check-3.txt`, not on a run of mine.
