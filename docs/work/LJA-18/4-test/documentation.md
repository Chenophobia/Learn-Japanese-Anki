# LJA-18 documentation report

## Changed

- `CHANGELOG.md`: added one line under Unreleased/Changed for Sentences, ending (LJA-18).
- `docs/explanation/rationale.md`: added a "Sentences" section with the non-obvious
  decisions (particle-scan tiling, the fewer-than-two-tiles exclusion, the mixed-in
  tile cap, interchangeable repeated tiles, no request/no score, romaji leaving
  kanji untouched, the shared `splitExample`/`useCardAudio` extraction).
- `docs/architecture.md`: left alone. No new top-level folder, no changed diagram,
  no changed cross-cutting concern; `src/client/` and `src/shared/` entries already
  cover the new files.
- `docs/README.md`: left alone. No new how-to or reference page, matching Listening's
  precedent of living only in the changelog and rationale.

## Evidence

- Ticket, `docs/work/LJA-18/2-design/design.md`, `docs/work/LJA-18/3-build/report.md`,
  `git diff main...HEAD --stat`.
- Read `src/shared/sentences.ts`, `src/shared/example-text.ts`,
  `src/client/audio/useCardAudio.ts`, `src/client/components/SentenceRound.tsx`,
  `src/shared/romaji.ts` to check every rationale bullet against the real code.
  Corrected one bullet: romaji does not work "word by word" as the design doc
  said, it converts kana mora by mora in `toRomaji` and passes an unrecognized
  character (kanji) through unchanged — verified by reading `toRomaji`'s loop
  and the `SentenceRound.tsx` call site (`toRomaji(item.japanese)`).
  Confirmed `card-audio.ts`/`listening.ts` no longer define `japaneseOnly`/
  `parenthetical` and now import `splitExample` (`grep`).
- `node scripts/check-docs.mjs` exits 0 after each edit.

## Not verified

The running app was not exercised; the orchestrator's browser drive is the
proof that the Sentences mode itself works as described.
