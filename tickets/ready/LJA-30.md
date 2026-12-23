# The operator guides act on the app that is really running

Short name: Safe operator guides
In one sentence: Whoever follows a guide to add a user, reset a password, load a new curriculum or back up reaches the running app with the running version, never an older copy of the code.
Version: fix

## Goal
Every command in the runbook and the how-to pages that touches the deployed app uses the deployed image and the deployed app's own Compose file, so that following a page can never run old code on the live database.

## Done-check (must be able to pass or fail)
1. No page tells the operator of the deployed app to run a Compose command that resolves to the root Compose file. Each such command names the deploy Compose file, and `docker compose ... config --images` for the command as written prints the registry image, not a locally built one. The one place that builds on the host on purpose, in the runbook, may keep the root file and says that it replaces the deployed image with whatever code is in that checkout.
2. The page about loading a changed curriculum starts from "the change is live" and says how to see that the running image holds it. It no longer builds from a checkout. Its order stays: stop, copy the database, dry run, confirmed run, start.
3. Add a user, reset a password and the dry run of the curriculum script work as written against a scratch data folder and a scratch copy of the deploy setup. The report shows the output lines the pages promise.
4. The pages say which folder the commands run from in words that are true for the deployed setup, and the settings file is described where that setup reads it.
5. The rationale page says in one line why there is no sign-up page: open registration on a public address drew bot accounts.
6. The gates and the documentation check pass.

## Proof wanted
- `npm run gates` and `npm run docs` output, green.
- The output of done-check 1 for each command that changed, before and after.
- The output lines of done-check 3. Where the sandbox has no Docker, run the same three scripts with `npm run` against a scratch data folder and say so.

## Known
- Found while reviewing LJA-28. On the host the app runs from the deploy Compose file with the image CI builds. The folder it runs from also holds a checkout, and nothing updates that checkout: it is still the version from before the React rebuild. The root Compose file there has `build: .`, so the pages' `docker compose run` would build that old version and run its script on the live database, and `docker compose build` followed by the confirmed curriculum script would load the old cards after deleting everyone's progress.
- Both Compose files use the same project name and the same data folder on the host, so stop and start already reach the right container. Only the commands that create a container or build an image are dangerous. Use one form everywhere anyway, so nobody has to know the difference.
- Checked on 2026-12-23 with the current registry image and a scratch data folder: create user, set password and the curriculum dry run all start from that image, so no build is needed.
- The host's update job pulls a new image every five minutes and restarts the container when the image changed. If that can happen in the middle of one of these guides, the guide says how to pause the job, in the words the roll back section already uses.
- Only pages change. No script, Compose file or image changes.
- Do not write the owner's name, the account's name, a home folder path or the live address into a page, a note or the report.

## Constraints
- Do not edit gate or CI configuration, or anything in the deploy folder.
- Commit locally on the branch the orchestrator checked out. Do not push.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/LJA-30`. Do not push.
