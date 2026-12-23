# LJA-28 build report

## What changed and why
- 18 `docs/work/*/4-test/gates.txt`: cut the home folder prefix from the 8 lines each that held it.
- `test/server/http/error-reporter.test.ts`: `withApp` mutes `console.error` for each test that uses it, so a provoked error prints no trace. The assertions and production logging are unchanged.
- `test/server/auth/{users,credentials,session}.test.ts`: the owner's first name, used as a username, became a neutral one.
- `.env.example`: dropped `SESSION_SECRET`, which the app never reads. A `.env` that still has it works.
- `tickets/TEMPLATE.md`: added the six lines Achentic reads and the privacy rule in `## Known`.
- `docs/archive/`: deleted (11 files). `64f0795` on GitHub's `main` holds it. Restore with `git checkout 64f0795 -- docs/archive`.

## What moved out of the archive
The first audit said nothing needed to move. That was wrong: I took one helper's word, and the rule that a proxy must forward `Host` was lost. All 11 files were then re-read.
Moved to `docs/explanation/rationale.md`: the `Host` rule, the curriculum's source and week names, the unit reorder and card edit hazards, the database import hazard, study order and "mature".

## For the documentation writer (true, and on no operator page yet)
- Runbook: nginx needs `proxy_set_header Host $host;`, or every sign-in answers 403. The tunnel's ingress rule points at nginx's port, above the catch-all.
- Runbook: the host must be able to pull the image: the package is public, or `docker login ghcr.io` with a `read:packages` token.
- Create a user, Reset a password: a username is 3 to 32 letters, digits, `-` or `_`; a password has 8 characters or more.
- Reset a password: open sessions stay signed in, for up to one day, or 365 with "Keep me signed in".
- Rebuild the curriculum, and the runbook's "changes nothing" entry: an edited card, an edited daily cap and reordered units need a rebuild too. Run `docker compose build` on the new checkout first, or the old cards are loaded after progress is wiped.

## Removed or simplified
`docs/archive/` and the dead `SESSION_SECRET` block. The only code added is three lines in one test helper.

## How I proved it
- `Host`: the same correct sign-in against the app answered 403 when `Host` was the upstream address, and 200 when it was the public name.
- `npm run gates`: ok, 1128/1128, no trace and no machine path in the output. `npm run docs`: ok.
- Browser check: 18 flows passed on the previous commit. Since then only Markdown changed.
- Home folder paths: 144 lines in 18 files on `main`, 0 now. Owner's first name: 27 lines in 4 files, 0 now.

## Gate failures
None. Verifier failures: the notes spelled out the searched strings (`c64b304`), then the lost `Host` rule (this commit).

## Not verified, not moved
- Claims about the host that the repository cannot confirm: nginx listens on 8089; its `nginx-proxy` container is not on the request path.
- Screen behaviour in the archived feature list was left to the code and tests.
- For the owner: whether the course PDF's content may be published. Also, the how-tos use the root Compose file and the host runs `deploy/compose.yml`; if the folder is not named `learn-japanese`, `docker compose stop` may miss the live app.
- No new search for passwords, keys or e-mail addresses.
