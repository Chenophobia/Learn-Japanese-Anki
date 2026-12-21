# Agent rules

## Engine

pstack is the engine. Any task that touches code runs through `/pstack:poteto-mode`, which picks the playbook (Feature, Bug fix, Refactoring).

mattpocock-skills are used only when a human types one of these by name:

- `/mattpocock-skills:grill-with-docs`, then `/mattpocock-skills:to-spec`, then `/mattpocock-skills:to-tickets` — turning an idea into tickets
- `/mattpocock-skills:triage` — labelling incoming issues
- `/mattpocock-skills:improve-codebase-architecture` — a report, never edits

Do not use mattpocock-skills for building, testing, reviewing, debugging, prototyping or research. Use the pstack playbook instead.

## Definition of done

1. `npm run gates` exits 0. Never edit `scripts/gates.sh`, `scripts/no-comments.sh`, `biome.json`, `tsconfig.json`, `knip.json` or `.github/` to get there; if a gate is wrong, stop and say so.
2. The ticket's done-check passes on the running app, driven with the project's `verify-<app>` skill, with evidence saved.
3. The report says what was not verified.

## Code

Enforced by gates, listed here so the first attempt passes. The TypeScript rules are pstack's `typescript-best-practices`, turned into checks:

- TypeScript strict. No `any`, no non-null `!`, no `as` except `as const`, no enums or other non-erasable syntax. Where a cast tempts you, narrow instead: a union with a literal tag and a `switch`, `in`, `instanceof`, or `satisfies`.
- Data from outside is `unknown` until a schema parses it: request bodies, responses, JSON text, text columns from the database. Write `const raw: unknown = JSON.parse(text)` or `const raw: unknown = await res.json()` on one line, then parse `raw` with a `zod/mini` schema. Derive the type from the schema with `z.infer`; do not write it twice. Shared schemas live in `src/shared/api.ts` and `src/shared/cards.ts`.
- Every promise is awaited or marked `void`. No nested ternaries.
- No comments in TypeScript or JavaScript, with no exceptions: no links, no doc comments, no `biome-ignore`, no `@ts-expect-error`. If code needs one, rename or restructure. Reasons that cannot live in code go in `docs/explanation/rationale.md`.
- No unused files, exports or dependencies. No copy-pasted blocks.
- Imports use the `.ts` extension.

## Notes every ticket leaves

The orchestrator names two files in its prompt, under `docs/work/<ticket>/`. Write them; the branch check sends the work back without them.

- `2-design/design.md`, before changing code: what you found, the shapes you considered, the one you chose and why, files you expect to touch, risks.
- `3-build/report.md`, when done: what changed and why, how you proved it, gate failures and how you resolved them, what you could not verify.

## Documentation

`README.md`, `CHANGELOG.md` and the pages under `docs/` have one fixed shape, set in `scripts/docs-standard.json` and checked by `npm run docs`. A documentation writer, a separate agent, updates them after your gates pass and before the verifier reads the change. When you build a ticket, leave those pages alone and say in the build report what a reader now needs to know: a new command, a new setting, a changed behaviour. Never edit `scripts/check-docs.mjs` or `scripts/docs-standard.json`. The one exception is `docs/explanation/rationale.md`: add the reason there when code needs one.

## Tickets

Goal, pass/fail done-check, proof wanted, known facts, real constraints. See `tickets/TEMPLATE.md`.

How big a ticket is (the owner's rule of 2026-12-21, after three days had produced 26 tickets here, many of them work that belonged together):

- One ticket is one goal: something the owner would name as one thing, with everything it needs (the behaviour, the look, the tests, the docs). Do not cut a goal into tickets by file, by layer or by step.
- Connected work is one ticket: work on the same screen or the same part of the app for the same reason, or work that makes no sense without the other. A `Depends on:` between two tickets nobody has started is a sign they are one ticket.
- A follow-up joins the open ticket. A fix, a missing test or a small addition for a ticket that is not merged goes into that ticket: added to its text while it waits, sent back with a note once it has started. It gets a ticket of its own only when the first one is merged.
- Small fixes share a ticket. Small unconnected fixes that wait at the same time go into one ticket named for what they are.
- Split only for a reason you can name, and name it in the ticket: it could not be built and checked in one go, or one half must be live before the other can be judged.
- Before filing, read what is waiting and add to a waiting ticket when the work belongs there. Say the number of the ticket the work went into, not a new one.

## Limits

Commit locally on the branch the ticket names. Do not push, deploy, delete data, or write under `.claude/`. Stop every process you start.

## This app

learn-japanese: a self-hosted FSRS flashcard app for JLPT N4, rebuilt in React. It must keep every feature of the SvelteKit version on `main`; the checklist is `docs/archive/react-rebuild-feature-inventory.md` and the reasons behind non-obvious code are in `docs/explanation/rationale.md`.

- Server: `src/server/`, plain `node:http`, run straight from TypeScript with `node --experimental-strip-types src/server/main.ts`. SQLite through better-sqlite3 and Drizzle; the schema and the migration in `drizzle/` must not change, because the live database on the Mac mini opens with them.
- Client: `src/client/`, React 19 and Tailwind 4, built by Vite into `build/client/`. Run `npm run build` before starting the server.
- Shared pure logic: `src/shared/`, tested in `test/shared/`.
- Tests live in `test/`, mirroring `src/`. `test/support/test-db.ts` gives a migrated in-memory database. Use `first` and `at` from `src/server/db/rows.ts` instead of indexing arrays.
- Verify with the `verify-learn-japanese` skill: `node tools/verify/drive.mjs all`. Add one flow file per feature under `tools/verify/flows/`.
- Never touch `deploy/`, the Dockerfile's runtime layout, or anything under `data/`.
