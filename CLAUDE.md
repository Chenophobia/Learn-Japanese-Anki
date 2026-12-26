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
- As simple as it can be. Take something away before adding something.

## Notes every ticket leaves

The orchestrator names two files in its prompt, under `docs/work/<ticket>/`. Write them; the branch check sends the work back without them.

- `2-design/design.md`, before changing code: what you found, the shapes you considered, the one you chose and why, files you expect to touch, risks.
- `3-build/report.md`, when done: what changed and why, how you proved it, gate failures and how you resolved them, what you could not verify.

## Documentation

`README.md`, `CHANGELOG.md` and the pages under `docs/` have one fixed shape, set in `scripts/docs-standard.json` and checked by `npm run docs`. A documentation writer, a separate agent, updates them after your gates pass and before the verifier reads the change. When you build a ticket, leave those pages alone and say in the build report what a reader now needs to know: a new command, a new setting, a changed behaviour. Never edit `scripts/check-docs.mjs` or `scripts/docs-standard.json`. The one exception is `docs/explanation/rationale.md`: add the reason there when code needs one.

## Tickets

Goal, pass/fail done-check, proof wanted, known facts, real constraints. See `tickets/TEMPLATE.md`.

How big a ticket is (the owner's rule of 2026-12-21, after three days had produced 26 tickets here, many of them work that belonged together):

- The test: would the owner describe both pieces of work as the same result, in one sentence? If yes, they are one ticket, even across several screens ("the app works on iPhone and iPad" is one ticket, every screen included). If no, they are separate tickets that build side by side.
- Never group by what happens to be waiting, by which files are touched, or by who asked when. Unrelated work is not added to a waiting ticket to save a number.
- A follow-up joins its own ticket while that is open. A fix, a missing test or a small addition to a result that is not merged yet goes into that ticket: added to its text while it waits, sent back with a note once it has started. It gets a ticket of its own only when the first one is merged.
- `Depends on:` only when a ticket really needs the other one's result. Two tickets nobody has started that have the same result and depend on each other are one ticket.
- Split one goal only when it is too big to build and check in one go, and say so in the ticket.
- Before filing, read what is waiting, apply the test, and tell the owner the number the work went into.

## The owner's standing rules

Set by the owner between 2026-12-16 and 2026-12-26, and the same in every project that is run with Achentic. A builder inside a ticket still follows "Limits" below: it commits on its branch, and the orchestrator opens the pull request.

- All work on this app goes through tickets, so it shows in mission control. File the ticket first and tell the owner its number, then build. Only the files tickets may not touch (this file, `.github/`, `.claude/`, the gate files) are changed directly, by a pull request, when the owner asked for the change.
- Tickets that do not need each other's result build side by side, two at a time unless the owner names another number.
- Every ticket ships through its own pull request, which GitHub squash-merges by itself when its checks pass. A verdict of PASS with minor notes merges too, with the notes in the pull request. Nothing is pushed straight to `main` and nobody merges by hand.
- Judge routine steps yourself instead of asking. A step that follows from what the owner asked for and can be undone is done first and reported afterwards. Merged, checked work goes to the development copy, and an issue that a merged pull request fixed is checked and closed, without asking. Production changes only by a release the owner asked for, as the next rule says. Ask only before something that cannot be undone or goes beyond the request, once, with everything in one question.
- Two environments, and a version only when the owner asks for one. Merged tickets collect in the development copy, which is reached over the private network. Production changes only when the owner says so: "release" raises the middle number, "release this as a fix" the last one, "release this as a big one" the first one, and "go back" puts the version before it live again. A session then runs Achentic's release command for this app, which writes the release notes from each ticket's "In one sentence" and `Change:` lines. Never release on your own judgement, and never suggest that a merge put something live. [Runbook](docs/runbook.md#deploy).
- A run nobody watches must not stop on a question. When a command is refused or a prompt appears, say so in one line and take the route that needs no approval: add what you found to the ticket and send it back, and keep the run going. Do not work around the refusal and do not change permission settings.
- GitHub workflows: none runs on a schedule, except Dependabot's monthly update. Each check runs once per change.
- Screens: clarity before decoration. Every screen works on a phone, a tablet and a computer, with a finger as well as a mouse. Show the owner a before and an after picture of a changed screen.
- Never play sound out loud on the machine. Mute test browsers, and inspect a sound file with a tool instead of playing it.

## Limits

Commit locally on the branch the ticket names. Do not push, deploy, delete data, or write under `.claude/`. Stop every process you start.

## This app

learn-japanese: a self-hosted FSRS flashcard app for JLPT N4, in React. It is live and in use, so no ticket drops a feature or resets anyone's progress unless it says so. The reasons behind non-obvious code are in `docs/explanation/rationale.md`.

- Server: `src/server/`, plain `node:http`, run straight from TypeScript with `node --experimental-strip-types src/server/main.ts`. SQLite through better-sqlite3 and Drizzle; the schema and the migration in `drizzle/` must not change, because the live database on the Mac mini opens with them.
- Client: `src/client/`, React 19 and Tailwind 4, built by Vite into `build/client/`. Run `npm run build` before starting the server.
- Shared pure logic: `src/shared/`, tested in `test/shared/`.
- Tests live in `test/`, mirroring `src/`. `test/support/test-db.ts` gives a migrated in-memory database. Use `first` and `at` from `src/server/db/rows.ts` instead of indexing arrays.
- Verify with the `verify-learn-japanese` skill: `node tools/verify/drive.mjs all`. Add one flow file per feature under `tools/verify/flows/`.
- Never touch `deploy/`, the Dockerfile's runtime layout, or anything under `data/`.
