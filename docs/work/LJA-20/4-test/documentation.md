# LJA-20 documentation report

## Changed

- `docs/architecture.md`: VOICEVOX added to the Context diagram as an optional dependency, and
  `voicevox.ts` to the code map row that names `talk.ts`.
- `docs/explanation/rationale.md`: six Talk entries added — the move of `voicevox.ts` to
  `src/server/`, the quote-depth sentence splitter, `synthesizeSentence`'s no-retry
  `null`-on-failure, the voice-name cache not caching failure, and the turn id allocated before
  streaming so the "speaking" mark survives the partial-to-committed swap.
- `docs/reference/configuration.md`: `VOICEVOX_URL`/`VOICEVOX_SPEAKER` added to the Talk table,
  since `talk.ts` now reads them at runtime, not only `npm run audio`; the app has no fallback
  address where the script falls back to `127.0.0.1:50021`.
- `CHANGELOG.md`: one Unreleased/Changed line for `/talk`'s speech, sound toggle, speaker button
  and voice credit (LJA-20).
- `docs/README.md`, how-to pages: unchanged — no new task or setting needs its own page.

## Evidence

- `src/server/talk.ts`: `speechEnabled`, `talkVoiceName`, `synthesizeSentence`, `DEFAULT_SPEAKER`.
- `scripts/audio.ts`: `VOICEVOX_URL ?? "http://127.0.0.1:50021"`, confirming the divergence.
- `src/shared/talk.ts`: `createSentenceSplitter` quote-depth tracking.
- `src/client/pages/Talk.tsx`: `idRef` increments before `streamingPartnerIdRef.current` is set.
- `docs/work/LJA-20/3-build/report.md` "For the docs writer" section.
- `node scripts/check-docs.mjs` exits 0 after the edits.

## Not verified

- The running `/talk` page itself (headless Chrome cannot start here); relied on the build report.
