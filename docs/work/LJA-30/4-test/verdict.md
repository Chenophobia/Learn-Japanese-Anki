# LJA-30: independent verdict

The goal is that whoever follows an operator guide reaches the running app with the running version, never an old checkout. The change does that. I found three small notes and nothing that blocks. I verified commit `613006c`, which changes only pages and work notes.

## What I ran

- **Gates:** `sh scripts/gates.sh` ended with `gates: ok`. 1128 tests passed, none failed, and there were 0 clones.
- **Documentation check:** `npm run docs` printed `docs: ok (11 pages)`.
- **Project check:** I read the orchestrator's run, because Chrome cannot start here. It shows 18 flows passed and exit 0. That run is from 03:57, one minute before the last commit, which touches only pages and notes.
- **Compose commands:** I reran the author's `compose-images.sh`. All 17 commands that name `deploy/compose.yml` resolve to the registry image. The one command that resolves to a local build is the deliberate `up -d --build` in the runbook.
- **Scripts:** I reran the author's `operator-scripts.sh`. The output matches the lines the pages promise.

## My own attempts to break it

**Scratch copy of the deploy setup**
- I put different `.env` files in the parent folder and in `deploy/`. The app gets the parent one, as the pages now say. The data mount resolves to the parent's `data/`.
- Both Compose files resolve to the project name `learn-japanese` when the folder has that name.
- Running a guide's command from inside `deploy/` fails with "no such file". It does not fall back to the root file.
- After the rollback edit to a `sha-` tag, the same command resolves to that tag.
- The runbook's `sed` line produces a valid launchd file.

**Real server on port 7660 with a scratch database**
- **Create a user:** the new user signed in. A taken name, a bad name and a short password were each refused with exit 1.
- **Reset a password:** the old password then answered 400 and the new one 200. Progress was kept and the open session stayed valid, as the page says. An unknown user was refused with exit 1.
- **Rebuild the curriculum:** the dry run exited 1 and kept both studied cards. The confirmed run reset progress to 0. Restoring the backup brought both cards back, and sign-in still worked.

Two of my early runs stopped on faults in my own script: a missing `remember` field and a leftover kill timer. The corrected run passed.

## Findings (minor)

1. **The password warning is on only one of two pages.** `docs/how-to/create-a-user.md:30` now says the shell history can keep the password. `docs/how-to/reset-a-password.md` has the same kind of command and no warning.
2. **The scripts still say the opposite.** `scripts/create-user.ts:18` and `scripts/set-password.ts:18` print that the password "does not land in shell history". This text is older than the change, and the ticket forbids script changes, so it needs a follow-up.
3. **The build report's count is off by one.** It says the "before" file shows 15 commands that resolve to a local build. The file shows 16, because the deliberate build is one of them.

The change adds no type assertion or other escape hatch, because it touches no TypeScript or JavaScript.

## What I could not check

- `run`, `exec`, `stop` and `start` against a Docker daemon, because the sandbox blocks its socket. The ticket records the three scripts starting from the registry image on 2026-12-23.
- The `exec app grep` step inside the container. The Dockerfile does copy `src/server` into the image, and the seed files hold card text that `grep` finds.
- Both `launchctl` commands, and that `up -d` starts a stopped container. `deploy/update.sh` does run `up -d` on every poll.
- The bot accounts behind the missing sign-up page. That reason rests on the ticket.

Every server I started has stopped, and nothing is listening on ports 7660 to 7669. The working tree is clean.

## Checklist

CHECK done-check 1: PASS - Every Compose command for the deployed app names `deploy/compose.yml` and resolves to the registry image, and the one deliberate host build says what it replaces.
CHECK done-check 2: PASS - The page starts from a live change, checks the running image with `exec app grep`, has no build step and keeps the order stop, copy, dry run, confirmed run, start, though the `exec` line itself could not run without Docker.
CHECK done-check 3: PASS - The three scripts printed the promised lines on a scratch data folder with `npm run`, which the ticket allows without Docker, and the deploy Compose file resolved correctly in a scratch copy.
CHECK done-check 4: PASS - The pages name the folder that holds `deploy/`, `data/` and `.env`, and a scratch run showed the deploy file reads that `.env`.
CHECK done-check 5: PASS - The Auth section of the rationale page gives the bot-account reason in one line.
CHECK done-check 6: PASS - My own runs ended with `gates: ok` and `docs: ok (11 pages)`.
CHECK typing: PASS - The diff touches no TypeScript or JavaScript, so it adds no escape hatch.
CHECK comments: PASS - The diff adds no comment to TypeScript or JavaScript, and the only new comments are in two shell scripts.
CHECK subtract: PASS - The `docker compose build` step is gone, and the agent's stop and start commands moved into one runbook section that the guides link to.
CHECK lean: PASS - Each `launchctl` command appears once in the pages, and no page text or code is left unneeded.
CHECK notes: PASS - The design note and the build report match the pages, apart from a count of 15 that should be 16.
CHECK docs: PASS - No page statement I could test is untrue after this change, and the missing history warning on the password reset page is a minor gap that existed before it.

VERDICT: PASS+NOTES
