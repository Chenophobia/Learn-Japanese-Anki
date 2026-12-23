---
type: how-to
title: Create a user
sources:
  - scripts/create-user.ts
  - src/server/auth/credentials.ts
  - deploy/compose.yml
---

# Create a user

Add an account to the deployed app. There is no sign-up page, so this is the only way.

## Before you start

- You are on the host, in the folder that holds `deploy/`, `data/` and `.env`.
- The app is down for a few seconds while this runs.
- The username is 3 to 32 characters: letters `a` to `z` in either case, digits, `-` or `_`.
- The password has 8 characters or more.

## Steps

1. [Stop the update agent](../runbook.md#stop-and-start-the-update-agent), so that it does not start the app in the middle of these steps.
1. Stop the app, so that one process at a time touches the database.

   ```sh
   docker compose -f deploy/compose.yml stop
   ```

1. Run the script with the username and password in the environment. Your shell history can keep this command, password included.

   ```sh
   docker compose -f deploy/compose.yml run --rm \
     -e CREATE_USER_USERNAME=<username> \
     -e CREATE_USER_PASSWORD='<password>' \
     app npm run create-user
   ```

1. Start the app.

   ```sh
   docker compose -f deploy/compose.yml start
   ```

1. [Start the update agent](../runbook.md#stop-and-start-the-update-agent) again.

## Check it worked

The script prints `Created user "<username>" (id <id>).` Look for that line, not the exit code. A pipe through `tail` reports the exit code of `tail`.

## If it fails

A username or password that breaks the rules above is refused with a message and a non-zero exit code. So is a username that is taken. Pick another name, or [reset the password](reset-a-password.md) of the existing account. In each case, finish the steps so that the app and the agent run again.
