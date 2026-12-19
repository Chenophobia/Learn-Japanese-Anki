---
type: how-to
title: Rebuild the curriculum
sources:
  - scripts/reseed.ts
  - src/server/seed/
---

# Rebuild the curriculum

Load a changed curriculum into a database that already has one. This destroys the study progress of every user. Accounts and sessions survive.

## Before you start

- The change is one of shape: cards added or removed, units regrouped. A renamed chapter or unit needs no rebuild, because titles resync on every start.
- You are on the host, in the folder with `docker-compose.yml`.
- Every user knows their progress is about to be lost.

## Steps

1. Stop the app.

   ```sh
   docker compose stop
   ```

1. Copy the database.

   ```sh
   cp data/app.db "data/app.db.bak-$(date +%Y%m%d%H%M%S)"
   ```

1. Run the script without the confirmation. It prints the row counts it would destroy and exits 1.

   ```sh
   docker compose run --rm app npm run reseed
   ```

1. Run it again with the confirmation.

   ```sh
   docker compose run --rm -e RESEED_CONFIRM=yes app npm run reseed
   ```

1. Start the app.

   ```sh
   docker compose start
   ```

## Check it worked

Sign in and open the map. It shows the changed chapters and units, with no progress.

## If it fails

Stop the app, copy the backup over `data/app.db` and start the app. The database is back to where it was before step 3.
