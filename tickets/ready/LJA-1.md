# Sign in, sign out and the page guard

## Goal
A user created by the operator can sign in, stay signed in, and sign out in the React version, and nobody reaches any other page without signing in.

## Done-check (must be able to pass or fail)
On the running app, with a user made by `npm run create-user`:
1. Opening `/stats?range=30` while signed out lands on `/login?next=%2Fstats%3Frange%3D30`.
2. A wrong password shows "Incorrect username or password." and the username field still holds what was typed.
3. The right password lands back on `/stats?range=30`. The `session` cookie is http-only and SameSite=Lax; without "Keep me signed in on this device" it lasts a day, with it a year.
4. While signed in, opening `/login` goes to `/`.
5. "Sign out" in the header ends the session: the cookie is gone, the session row is deleted, and opening `/` goes to `/login` again.
6. A request with a made-up `session` cookie is treated as signed out and the cookie is cleared.
7. `next=//evil.example`, `next=/\evil.example` and a `next` with a tab or newline in it all land on `/` after signing in.
8. A POST from another origin to the sign-in or sign-out endpoint is refused.

## Proof wanted
- `npm run gates` output, green.
- A new flow `tools/verify/flows/auth.mjs` that drives steps 1 to 7 in the browser, with screenshots, passing in `node tools/verify/drive.mjs all`.
- Server tests for the guard, sign-in, sign-out and the origin check.

## Known
- The SvelteKit version on `main` is the reference for wording and behaviour. Its route tests for the guard, login and logout are good cases to carry over.
- The groundwork already ports sessions, password hashing (argon2), username rules, the safe-redirect rule and the operator scripts, with tests. A database made by the SvelteKit app must keep working, including its existing sessions and password hashes.
- The cookie is `Secure` only when `NODE_ENV=production`, so sign-in works on `http://127.0.0.1`.
- In production the app sits behind Cloudflare, a tunnel and nginx: it receives plain HTTP with the real `Host` header and `X-Forwarded-Proto: https`. The origin check must pass there, so compare hosts, not schemes.
- There is no sign-up page and there must not be one.
- The sign-in page's look: a centred card on the paper background, "Sign in" heading, labelled fields, a full-width dark button, the error in a red box.
- Every per-user response is `Cache-Control: no-store`.
- The full parity list is in `docs/react-rebuild/feature-inventory.md`; this ticket covers its "Accounts" section.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
- Keep the database schema and migrations as they are.
