# LJA-22: documentation pass

## Changed

- `CHANGELOG.md`: added one line under Unreleased/Changed for the new End-and-review feature,
  ending (LJA-22). The user-visible behaviour (corrections, new words, encouragement, the
  nothing-to-correct case, New talk clearing it) was not in the changelog before this ticket.
- `docs/architecture.md`, `docs/reference/configuration.md`: left unchanged. The review endpoint
  reuses the Talk daily cap, the same-origin guard and the `src/shared/` validation pattern these
  pages already describe in general terms; it adds no new environment variable, folder or
  deployment edge, so no sentence they contain became false.
- `docs/explanation/rationale.md`: already correct as the build left it (three bullets added
  under Talk). Checked each against the code and left the wording as is.

## Evidence

- `git diff main...HEAD -- src/server/talk.ts src/server/http/app.ts src/shared/talk.ts`: the
  non-streamed `output_config.format` call, the `z.toJSONSchema(talkReviewSchema)` reuse, the
  empty-array "nothing to correct" shape, `talkTurnBudget()` reusing `talkTurnAllowed`/
  `recordTalkTurn`, and `requireTalkUser`'s `rejectCrossOrigin` call on `/api/talk/review` back
  the three rationale.md bullets and the changelog line.
- `src/server/http/app.ts:89-101`: `sendJson` sets `cache-control: no-store` on every response,
  including the review endpoint's — already covered by configuration.md's generic description.
- `node scripts/check-docs.mjs`: `docs: ok (11 pages)`.

## Not verified

- No change checked against the running app or a browser; this pass only read the diff, the
  ticket, the design and build reports, and the doc source files.
