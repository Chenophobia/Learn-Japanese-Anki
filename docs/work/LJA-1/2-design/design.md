# LJA-1 design

## Found

`http/app.ts` only serves static assets and an SPA shell; no routes exist yet.
Groundwork already ported `session.ts`, `users.ts`, `credentials.ts`,
`password.ts`, `safe-redirect.ts` with tests, but no `SESSION_COOKIE` constant
and no username lookup. The SvelteKit reference on `main` guards every route in
`hooks.server.ts`, signs in via a form action in `routes/login/+page.server.ts`
(SSR, `fail`/`redirect`), and signs out via `routes/logout/+server.ts`.
`vite.config.ts` already proxies `/api` and `/logout` to the backend in dev —
groundwork's hint at the intended route shape.

## Shapes considered

1. **Port the SvelteKit form action verbatim** (plain `<form method=POST>`,
   server re-renders the page with the error on failure). Rejected: the
   feature inventory deliberately dropped no-JS SSR pages ("only the theme is
   painted server-side"); re-rendering a full page server-side for the error
   case would reintroduce it.
2. **JSON fetch actions** at `POST /api/login` and `POST /logout`, returning
   `{ redirectTo }` on success or `{ error, username }` on failure, cookie set
   via `Set-Cookie`. Client does `location.href = redirectTo` itself. Fits the
   SPA architecture and matches the dev-proxy hint.

Chose (2).

## Guard

A pure function, `routeForSession(pathname, search, authenticated)`, returns
a redirect location or `null`. `app.ts` calls it after the existing
asset-bypass, before `sendIndex`, so assets stay unauthenticated. A stale
session cookie (id present, no row) always clears the cookie, on every branch
(redirect, login page, logout).

## Origin check

`auth/origin.ts`: compares `new URL(origin).host` to the raw `Host` header,
never the scheme, so it passes behind the tunnel/nginx (`X-Forwarded-Proto:
https`, plain-HTTP `Host`). Missing or mismatched `Origin` on `POST /api/login`
or `POST /logout` is refused with 403; browsers always send `Origin` on POST.

## Files touched

`src/server/auth/session.ts` (cookie name const), `users.ts` (lookup by
username), new `auth/origin.ts` and `auth/guard.ts`, `http/cookies.ts`
(serialize/clear), `http/app.ts` (routing), `main.ts` (wire `db` in), new
`client/pages/Login.tsx`, `App.tsx` (route switch + sign-out control), new
`test/server/auth/{origin,guard}.test.ts`, extended `test/server/http/app.test.ts`,
new `tools/verify/flows/auth.mjs`.

## Risks

- Unbounded POST body (cap the read).
- Breaking the existing asset-serving tests if the guard runs too early.
- `exactOptionalPropertyTypes`/`noUncheckedIndexedAccess` friction reading
  headers and cookies.
- Cannot run the browser flow in this sandbox (no Chrome); only drive it over
  plain HTTP and `node --test`.
