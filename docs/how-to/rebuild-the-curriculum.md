---
type: how-to
title: Rebuild the curriculum
sources:
  - scripts/reseed.ts
  - src/server/seed/
  - deploy/compose.yml
---

# Rebuild the curriculum

Load a changed curriculum into a database that already has one. This destroys the study progress of every user. Accounts and sessions survive.

## Before you start

- The change is to cards (added, removed or edited), to a daily cap, or to units (regrouped or reordered). A renamed chapter or unit needs no rebuild, because titles resync on every start.
- The change is live: it is merged, and the update agent has deployed the image that CI built from it.
- You are on the host, in the folder that holds `deploy/`, `data/` and `.env`.
- Every user knows their progress is about to be lost.

## Steps

1. [Stop the update agent](../runbook.md#stop-and-start-the-update-agent), so that it does not start the app or change the image in the middle of these steps.
1. Search the running app for a line of your change.

   ```sh
   docker compose -f deploy/compose.yml exec app grep -rn '<text from your change>' src/server/seed
   ```

   The output shows the new line. For a removed card, expect no output. For a new unit order, read the file with `docker compose -f deploy/compose.yml exec app cat src/server/seed/<file>`. If the change is not there, start the agent again and stop here.

1. Stop the app.

   ```sh
   docker compose -f deploy/compose.yml stop
   ```

1. Copy the database.

   ```sh
   cp data/app.db "data/app.db.bak-$(date +%Y%m%d%H%M%S)"
   ```

1. Run the script without the confirmation. It prints the row counts it would destroy and exits 1.

   ```sh
   docker compose -f deploy/compose.yml run --rm app npm run reseed
   ```

1. Run it again with the confirmation.

   ```sh
   docker compose -f deploy/compose.yml run --rm -e RESEED_CONFIRM=yes app npm run reseed
   ```

1. Start the app.

   ```sh
   docker compose -f deploy/compose.yml start
   ```

1. [Start the update agent](../runbook.md#stop-and-start-the-update-agent) again.

## Check it worked

Sign in and open the map. It shows the changed chapters and units, with no progress.

## If it fails

[Stop the update agent](../runbook.md#stop-and-start-the-update-agent) and the app, copy the backup over `data/app.db`, then start both. The database is back to where it was before the confirmed run.
