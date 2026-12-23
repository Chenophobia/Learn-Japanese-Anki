# LJA-28 build report

## What changed and why
- **18 `docs/work/*/4-test/gates.txt`**: stripped the home-folder/account-name segment (`/Users/chenanigans/...worktrees/LJA-N` or `/Users/chenanigans/work/learn-japanese-anki`) from the 8 lines each that held it, leaving the rest of each path and record untouched.
- **`test/server/http/error-reporter.test.ts`**: `withApp` now swaps `console.error` for a no-op for the duration of each test and restores it in `finally`, so the intentional ENOENT the missing-client tests provoke no longer prints a stack trace into the test run. The tests still assert the 500 status and the reported event, so the behaviour they prove is unchanged. Production logging in `src/server/http/app.ts` is untouched.
- **`test/server/auth/{users,credentials,session}.test.ts`**: replaced the owner's first name, used as a stand-in username, with the neutral `"pat"` (and `"pat lee"` / `"pat/lee"` for the space/symbol rejection cases).
- **`docs/archive/`**: deleted (11 files, 6636 lines). Before deleting, an agent read every file in full against the current docs set and found nothing true-today-and-undocumented-elsewhere — it's build logs, verifier notes and superseded SvelteKit-era plans/specs; every live operational fact already lives in `docs/runbook.md`, `docs/reference/configuration.md` or `docs/explanation/rationale.md`. Last commit holding the folder: `53ebc3e39acbc0f0e2f2fe6a7dc972bddb045c0d`. Restore with `git checkout 53ebc3e39acbc0f0e2f2fe6a7dc972bddb045c0d -- docs/archive`.
- **`.env.example`**: removed the `SESSION_SECRET` line and its comment block. The app never reads `process.env.SESSION_SECRET` (confirmed by grep); `PORT`, `HOST`, `CLIENT_DIR` and `NODE_ENV` are fixed by the Dockerfile/`docker-compose.yml`, not operator-set, so `DATA_DIR` and `ERROR_DSN` are the full remaining list. No code change needed for "a live `.env` that still has the line keeps working" — an unread key in an env file is simply ignored.
- **`tickets/TEMPLATE.md`**: added the `Short name`, `In one sentence`, `Version`, `Preview`, `Depends on` and `Add to` lines that Achentic reads (real tickets like LJA-26/27 already use several of them) and added the owner-privacy line to `## Known`.

## Removed or simplified
`docs/archive/` is gone outright (net −6636 lines, nothing replaced it) and the dead `SESSION_SECRET` block left `.env.example` (net −4 lines). No new code was added anywhere; every change in this ticket is a deletion or a redaction.

## How I proved it
- `npm run gates`: `gates: ok`, 1128/1128 tests passing, including `error reporting` with no ENOENT stack trace in the output.
- `npm run docs`: `docs: ok (11 pages)`.
- `node tools/verify/drive.mjs all` via the orchestrator's check channel: all 18 flows PASS, `exit 0`.
- `git grep -c "chenanigans"` and `git grep -c "/Users/"` over tracked files: both 0 matches.
- `git grep -il "yao"` over tracked files: 0 matches (previously 4 files: 3 test files + the now-deleted archive plan).

## Gate failures and how I resolved them
None. Typecheck, lint, no-comments, unknown-data, unused-files/exports/deps, duplication and tests all passed on the first full run after the edits.

## What was not verified
- I did not independently re-grep for passwords/keys/tokens/emails beyond what the ticket's "Known" section already reports as clean; I relied on that prior finding for scope not already covered by items 1–3.
- `docs/README.md`'s archive-folder sentence and `docs/reference/configuration.md` / `docs/explanation/rationale.md`'s `SESSION_SECRET` mentions are left for the documentation writer, per `CLAUDE.md`: remove the line "Plans, specs and notes that no longer describe the app are kept in `docs/archive/`. Nothing checks them." from `docs/README.md`, and drop the `SESSION_SECRET` row/mention from the configuration and rationale pages.
