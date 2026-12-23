# LJA-28 verification

**Goal:** the public repository holds only current, used pages and nothing private about its owner, and the app itself does not change. The branch meets that goal. I have three small notes, none blocking.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0 with 1128 of 1128 tests passing. Its 2,572 lines of output hold no home folder path, no `ENOENT` and no stack trace.
- **Documentation check:** `npm run docs` printed `docs: ok (11 pages)`.
- **Browser check:** I read the orchestrator's run, which shows 18 flows passed and exit 0. It finished about a minute before the last commit, `972ff65`. That commit changes only Markdown, so the result still stands.
- **Running app:** I started the real server on port 7660 with the project's own harness, a throwaway database and `SESSION_SECRET=changeme` set.
- **Tests on a broken copy:** in a temp copy I deleted the server's `report(...)` call. The error-reporting test failed (`0 !== 1`), so muting the output did not blunt it.

| Check on the running app | Result |
| --- | --- |
| Sign in with the stale `SESSION_SECRET` set | 200, nothing logged about it |
| Sign in with `Host` set to the upstream address | 403 |
| Sign in with `Host` set to the public name | 200 |
| Session length, normal and "Keep me signed in" | 1 day and 365 days |
| Map, study, rate a card, stats | all worked, 11 chapters |
| Old session after a password reset | still signed in, as the page now says |
| Names of 2 or 33 characters, a name with a space, a 7-character password, a taken name | all refused with exit 1 |
| Server without a usable client folder | 500, and the stack trace is still logged in production |

## What I found

| Searched for | Before | Now |
| --- | --- | --- |
| Lines with the account's name | 144 in 18 files | 0 |
| Lines with the owner's first name | 27 in 4 files | 0 |

- **Gate records:** all 144 changed lines lost only the folder prefix.
- **Archive:** `64f0795` is on `main` and holds all 11 files, identical to what was deleted. No checked page links to the folder.
- **Current `main`:** it is one commit ahead, a new ticket file. That adds neither name and does not overlap this change.
- **Code:** nothing under `src/` changed, and there are no type assertions or other escape hatches.

### Notes, not blocking
1. **One reason was lost with the archive.** The old README said sign-up was removed because open registration on a public domain drew bot accounts. The pages still say there is no sign-up page, but no longer say why. One line in `docs/explanation/rationale.md` would keep it.
2. **`ERROR_DSN` has a two-line explanation in `.env.example`.** The ticket asks for one line each. The text is accurate and was there before this change.
3. **The build report is slightly behind the pages.** It says the card edit hazard moved to `rationale.md`, but the documentation writer then moved it to the how-to and the runbook. The writer's own note records that.

The notes also raise an older risk for the owner, which I did not test. The how-tos use the root Compose file, while the host runs `deploy/compose.yml`. If the host's folder is not named `learn-japanese`, `docker compose stop` could miss the live app.

## What I could not check
- **The browser check itself:** Chrome cannot start in this sandbox.
- **The host:** its nginx, tunnel, live `.env`, image access and the Docker commands on the pages. For `SESSION_SECRET` I tested the variable in the server's environment, not a real `.env` through Docker.
- **The archive, word for word:** I read the old README, the feature inventory, the two rebuild notes and the ideas page in full. I read most of the specs and only skimmed the two long plans and the curriculum plan.
- **A process list:** the sandbox blocks it. The harness stopped the servers I started, and nothing is listening on ports 7660 to 7669. I removed my temp copy, and the working tree is clean.

**Principles applied:** Prove It Works led me to test the sign-in rule and the muted test with real runs instead of trusting the report. Subtract Before You Add shaped the subtract and lean checks.

CHECK done-check 1: PASS - A search of every tracked file finds the account's name 0 times, down from 144 lines in 18 files, and each changed line lost only the folder prefix.
CHECK done-check 2: PASS - The full test run prints no stack trace, and the error-reporting test fails when I remove the server's report call in a copy.
CHECK done-check 3: PASS - A case-insensitive search finds the owner's first name in 0 tracked files, down from 27 lines in 4 files, and the sign-in tests use a neutral name.
CHECK done-check 4: PASS - The folder is gone, no checked page links to it, the restore commit holds all 11 files, and the operating facts I found in it are on their pages, with one lost background reason noted.
CHECK done-check 5: PASS - The file lists only `DATA_DIR` and `ERROR_DSN`, `SESSION_SECRET` is gone from it and the configuration page, and the app ran normally with the old variable still set.
CHECK done-check 6: PASS - The diff shows all six lines in the template, each with a short explanation, and the privacy rule in its Known line.
CHECK done-check 7: PASS - No file under `src/` changed, all 1128 tests pass, my HTTP run worked, and the orchestrator's browser check passed all 18 flows.
CHECK typing: PASS - The only TypeScript changes are test user names and three lines that mute and restore `console.error`, with no assertion or escape hatch.
CHECK comments: PASS - The diff adds no comment to any TypeScript or JavaScript file, and the no-comments gate passes.
CHECK subtract: PASS - The change deletes the 6,636-line archive and the unused `SESSION_SECRET` block, and adds only three lines of test code.
CHECK lean: PASS - The three added lines duplicate no existing helper, and no code was left dead or unneeded.
CHECK notes: PASS - The counts, restore commit, `Host` result and file list in the notes match what I measured, apart from one outdated line about where a fact ended up.
CHECK docs: PASS - The documentation check passes, and the new account, session and `Host` statements matched the running app while the curriculum statements matched the code.

VERDICT: PASS+NOTES
