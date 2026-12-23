# LJA-28 design

## Found
- 18 `docs/work/*/4-test/gates.txt` each hold 8 lines with a `file://` home-folder path (account name + worktree folder) from stack traces the server logs for an intentional ENOENT in `test/server/http/error-reporter.test.ts`. One source: `console.error(error)` in `requestListener` (`src/server/http/app.ts`), hit by 4 tests that start the app with a missing `clientDir`.
- The owner's first name is used as a fake username in `test/server/auth/{users,credentials,session}.test.ts` (and in the archived SvelteKit-era plan, which items 4 removes).
- `docs/archive/` (6636 lines across 11 files: old SvelteKit build plans/specs, a pre-rebuild README, a curriculum plan, a feature inventory, an ideas log) is mostly history, but not all of it. A first one-helper pass wrongly found nothing to move. A full re-read found true facts on no page: the proxy must forward `Host`, registry pull access, account rules, session lifetime, curriculum edit hazards and source. Reasons go to `rationale.md`; operator steps are listed in the build report for the documentation writer.
- `.env.example` had `SESSION_SECRET` (never read, confirmed by grep) and was otherwise correct: `PORT`/`HOST`/`CLIENT_DIR`/`NODE_ENV` are fixed by the Dockerfile/compose, not operator-set, so only `DATA_DIR` and `ERROR_DSN` belong.
- `tickets/TEMPLATE.md` was missing the `Short name`/`In one sentence`/`Version`/`Preview`/`Depends on`/`Add to` lines that real tickets (e.g. LJA-26/27, this one) already use.

## Shapes considered
- For the stack-trace lines: strip the whole `file://...` match, or just the account/home segment. Chose stripping only the account's home-folder path up to and including the ticket's working folder, keeping `file://` and the trailing `src/...` path, so the record still reads as a path, per "the rest of each record stays as it was."
- For item 2: remove `console.error` from `app.ts` (changes production behaviour, which the ticket forbids) vs. mute `console.error` only inside the test's `withApp` helper. Chose muting in the test, since only the test *run's printed output* must change, not what a deployed server logs.

## Files touched
`docs/work/*/4-test/gates.txt` (18), `test/server/http/error-reporter.test.ts`, `test/server/auth/{users,credentials,session}.test.ts`, `docs/archive/**` (deleted), `.env.example`, `tickets/TEMPLATE.md`, `docs/explanation/rationale.md`.

## Risks
- Muting `console.error` globally during `withApp` could hide an unrelated failure if one occurred mid-test; scoped tightly to the helper's own try/finally so it only spans each test's own requests.
- Renaming the owner's name, used as a stand-in username, to `"pat"` must stay length-3+ and plain so the username-validation tests keep testing the same boundaries.

## Removed or simplified
Removed `docs/archive/` outright (6636 lines; what was still true moved, see Found) and the dead `SESSION_SECRET` block from `.env.example` — both net deletions, no replacement code.
