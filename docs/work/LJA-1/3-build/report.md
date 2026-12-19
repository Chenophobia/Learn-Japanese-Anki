# LJA-1 report

## What changed and why

Added sign-in, sign-out, and a page guard, matching the SvelteKit app on
`main` behaviourally but as JSON actions over the existing SPA shell (per
`docs/react-rebuild/feature-inventory.md`'s "only the theme is painted
server-side" decision, not full SSR).

- `src/server/auth/guard.ts` (new): pure `routeForSession(pathname, search,
  authenticated)`, the guard decision as data, not scattered conditionals.
- `src/server/auth/origin.ts` (new): `originAllowed` compares `Origin`'s host
  to the raw `Host` header, ignoring scheme, so it survives the
  Cloudflare/tunnel/nginx hop.
- `src/server/auth/session.ts`: exported `SESSION_COOKIE`.
- `src/server/auth/users.ts`: added `getUserByUsername`.
- `src/server/http/cookies.ts`: added `sessionCookieHeader` /
  `clearedSessionCookieHeader`.
- `src/server/http/app.ts`: `POST /api/login`, `POST /logout` (matching the
  route shape `vite.config.ts`'s dev proxy already assumed), and the guard
  wired in after the existing asset bypass so assets stay unauthenticated. A
  stale session cookie is cleared on every response branch.
- `src/client/pages/Login.tsx` (new), `src/client/App.tsx`: a route switch on
  `location.pathname` (no router dependency, matches ticket scope) and a
  "Sign out" control standing in for LJA-2's header.
- `tools/verify/flows/auth.mjs` (new): browser flow for done-check steps 1-7.

## How I proved it

- `npm run gates`: green (typecheck, biome, no-comments, knip, jscpd, 197
  `node --test` cases, up from 158).
- New/extended tests: `test/server/auth/{origin,guard}.test.ts`,
  `test/server/http/app.test.ts` (login, logout, guard, origin, stale-cookie
  cases), `test/server/http/cookies.test.ts` (cookie header shape, Secure
  only in production).
- A standalone script started the real server (`src/server/main.ts`) on a
  throwaway `DATA_DIR`, created a real user with `npm run create-user`, and
  drove all 8 done-check steps over plain HTTP, including the three bad
  `next` values and the made-up session cookie. All matched.
- `npm run build` succeeds against the final diff.
- Two independent review passes (Standards, Spec) against the diff: Spec
  found every done-check item covered with no deviation that matters;
  Standards found no hard rule violation, only a repeated same-origin check
  in `handleLogin`/`handleLogout`, which I collapsed into
  `rejectCrossOrigin`. Re-ran gates after that fix — still green.

## Gate failures

None once Biome's own formatting and `useButtonType` (both `<button>`s
needed an explicit `type`) were applied/fixed during the first pass.

## What I could not verify

- `tools/verify/flows/auth.mjs` itself: headless Chrome cannot start in this
  sandbox, so this flow has not actually run. Its logic was checked against
  the plain-HTTP proof above and reviewed for React-controlled-input
  pitfalls (it sets input values through the native setter + `input` event,
  since the component reads React state, not raw DOM values). The
  orchestrator's browser-drive pass (`.verify-evidence/orchestrator-drive.txt`)
  is the real check.
- The exact look of the sign-in page in a real browser (only checked via
  markup/class review against the SvelteKit reference, not a screenshot).
