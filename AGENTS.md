# Rules for agents

Requests come through [Achentic](https://github.com/Chenophobia/Achentic), which builds, checks, merges and releases. This page holds what is particular to this app.

- When the owner asks for a change in a chat, put it on Achentic's list (`node achentic.mjs add` in its folder) and tell them the number.
- Production changes only when the owner asks for a release.
- Before you finish, `npm run gates` exits 0. Never edit `scripts/gates.sh`, `scripts/no-comments.sh`, `biome.json`, `tsconfig.json`, `knip.json` or `.github/` to get there; if a gate is wrong, say so. Change them only when the request is about them.
- No GitHub workflow runs on a schedule, except Dependabot's monthly update. Each check runs once per change.
- Never play sound out loud. Mute test browsers, and inspect a sound file with a tool.

## Code

Enforced by `npm run gates`, listed here so the first attempt passes:

- TypeScript strict. No `any`, no non-null `!`, no `as` except `as const`, no enums or other non-erasable syntax. Where a cast tempts you, narrow instead: a union with a literal tag and a `switch`, `in`, `instanceof`, or `satisfies`.
- Data from outside is `unknown` until a schema parses it: request bodies, responses, JSON text, text columns from the database. Write `const raw: unknown = JSON.parse(text)` or `const raw: unknown = await res.json()` on one line, then parse `raw` with a `zod/mini` schema. Derive the type from the schema with `z.infer`; do not write it twice. Shared schemas live in `src/shared/api.ts` and `src/shared/cards.ts`.
- Every promise is awaited or marked `void`. No nested ternaries.
- No comments in TypeScript or JavaScript, with no exceptions: no links, no doc comments, no `biome-ignore`, no `@ts-expect-error`. If code needs one, rename or restructure. Reasons that cannot live in code go in `docs/explanation/rationale.md`.
- No unused files, exports or dependencies. No copy-pasted blocks.
- Imports use the `.ts` extension.
- As simple as it can be. Take something away before adding something.

## Documentation

`README.md`, `CHANGELOG.md` and the pages under `docs/` have one fixed shape, set in `scripts/docs-standard.json` and checked by `npm run docs`. Change a page when what it says is no longer true. Never edit `scripts/check-docs.mjs` to pass.

## This app

learn-japanese: a self-hosted FSRS flashcard app for JLPT N4, in React. It is live and in use, so no change drops a feature or resets anyone's progress unless it says so. The reasons behind non-obvious code are in `docs/explanation/rationale.md`.

- Server: `src/server/`, plain `node:http`, run straight from TypeScript with `node --experimental-strip-types src/server/main.ts`. SQLite through better-sqlite3 and Drizzle; the schema and the migration in `drizzle/` must not change, because the live database on the Mac mini opens with them.
- Client: `src/client/`, React 19 and Tailwind 4, built by Vite into `build/client/`. Run `npm run build` before starting the server.
- Shared pure logic: `src/shared/`, tested in `test/shared/`.
- Tests live in `test/`, mirroring `src/`. `test/support/test-db.ts` gives a migrated in-memory database. Use `first` and `at` from `src/server/db/rows.ts` instead of indexing arrays.
- Verify with the `verify-learn-japanese` skill: `node tools/verify/drive.mjs all`. Add one flow file per feature under `tools/verify/flows/`.
- Never touch `deploy/`, the Dockerfile's runtime layout, or anything under `data/`.
