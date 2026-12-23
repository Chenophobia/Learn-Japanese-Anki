---
type: how-to
title: Reset a password
sources:
  - scripts/set-password.ts
  - src/server/auth/credentials.ts
  - src/server/auth/session.ts
  - deploy/compose.yml
---

# Reset a password

Give an existing account a new password and keep its review history. There is no self-service reset.

## Before you start

- You are on the host, in the folder that holds `deploy/`, `data/` and `.env`.
- The app is down for a few seconds while this runs.
- The new password follows the rules in [Create a user](create-a-user.md#before-you-start).
- Open sessions stay signed in after the change. A session ends one day after sign-in, or 365 days with "Keep me signed in".

## Steps

1. [Stop the update agent](../runbook.md#stop-and-start-the-update-agent), so that it does not start the app in the middle of these steps.
1. Stop the app.

   ```sh
   docker compose -f deploy/compose.yml stop
   ```

1. Run the script with the username and the new password in the environment.

   ```sh
   docker compose -f deploy/compose.yml run --rm \
     -e SET_PASSWORD_USERNAME=<username> \
     -e SET_PASSWORD_PASSWORD='<password>' \
     app npm run set-password
   ```

1. Start the app.

   ```sh
   docker compose -f deploy/compose.yml start
   ```

1. [Start the update agent](../runbook.md#stop-and-start-the-update-agent) again.

## Check it worked

The script prints `Password updated for "<username>".`

## If it fails

An unknown username is refused with a non-zero exit code and nothing changes. Finish the steps so that the app and the agent run again. Do not delete and recreate the account: that removes its review history.
