# LJA-21: documentation

## Changed

- `docs/architecture.md`: Context diagram gains a line for the Whisper server, next to the
  Anthropic API line, since the app now makes an optional outbound call to it. The code map row
  for `talk.ts` and its siblings gains `whisper.ts`.
- `docs/reference/configuration.md`: sources gains `src/server/whisper.ts`; the Talk table gains
  `WHISPER_URL`.
- `CHANGELOG.md`: one line under Unreleased/Changed for the mic button, ending `(LJA-21)`.
- `docs/explanation/rationale.md`: already correct. The build added the two Talk bullets this
  change needed; rereading them against the branch's `whisper.ts` and `app.ts` found nothing stale.
- `docs/README.md`, `docs/runbook.md`, `README.md`: left alone. No new page or setting needs a
  row; the Anthropic API is not in the runbook's Dependencies either, so Whisper does not join it
  there for the same reason, an optional AI backend rather than host infrastructure.

## Evidence

- `git diff main...HEAD -- src/server/whisper.ts src/server/http/app.ts src/shared/talk.ts
  tools/verify/lib/harness.mjs`, read before writing the above.
- `docs/work/LJA-21/3-build/report.md` and the ticket, for what changed and why.
- `node scripts/check-docs.mjs`, exits 0 after the edits (11 pages).
- `cat .env.example`, confirms `WHISPER_URL` was never meant to join it; `ANTHROPIC_API_KEY` and
  `CLAUDE_MODEL` are not there either.

## Not verified

- The app was not run. Every statement above comes from reading the diff and the existing pages,
  not from driving `/talk`.
