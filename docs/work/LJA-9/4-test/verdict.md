Everything verifies. The one `as` cast in the diff context (`back as { romaji, mnemonic }`) is pre-existing kana code, unchanged; `ReadingWithRomaji` and `romaji.ts` add no assertions, no `any`, no `!`. No processes left running.

## Verdict report — LJA-9: romaji under kanji and vocabulary readings

**Branch:** `agent/LJA-9` vs `claude/project-thread-6gxuya`. Role: non-author live verifier. I did not edit, commit, or revert anything.

### What I ran
- `sh scripts/gates.sh` → **exit 0**, 668 tests pass, 0 fail (strict typecheck, biome, no-comments, knip, jscpd, full suite).
- `node --experimental-strip-types --test test/shared/romaji.test.ts` → **383 pass**, including the sweep over all **374** real kanji+vocab seed readings asserting non-empty output with no leftover kana.
- Read the orchestrator's `.verify-evidence/orchestrator-drive.txt` (Chrome can't start in this sandbox, as expected): **all 10 flows PASS**, including the new `romaji` flow confirming the done-check live — a turned kanji card (日) shows `"nichi / hi"` and a turned vocab card (食べる) shows `"taberu"`, both marked `lang="ja-Latn"`. The audio/study/practice/card-audio flows (LJA-6/LJA-8) still PASS.
- My own adversarial probes against `toRomaji` the author never wrote.

### What I found
- **Code matches the design note and build report.** `toRomaji` is a pure left-to-right mora scanner; katakana is derived from hiragana by the `+0x60` offset; `StudyCard.tsx` renders romaji only in the `kanji` and `vocab` branches via `ReadingWithRomaji`, leaving kana and grammar untouched (confirmed by reading the full `BackFace`). The `ReadingLine` that holds the speaker button is preserved, so LJA-6/LJA-8 are undisturbed.
- **Every claim in the report reproduces.** My runs: `まっちゃ`→matcha, `きって`→kitte, `コーヒー`→koohii, `きんえん`→kin'en, `にち / ひ`→"nichi / hi", plus the report's hand-checked `クレジットカード`→kurejittokaado, `びっくりする`→bikkurisuru, `しか〜ない`→shika〜nai. The dangling-sokuon seed fix (`むっ`→mu) works.
- **Adversarial cases the author didn't test all pass:** the classic ん-ambiguity `ほんや`→hon'ya and `こんや`→kon'ya; `さんにん`→sannin (ん stays "n" before an n-mora); katakana gemination `ニッポン`→nippon and `まッチャ`→matcha; `を`→o; `ぢ`→ji, `づ`→zu; empty string→"".
- **No new escape hatches.** `romaji.ts` has no `any`, no non-null `!`, no type assertions, no suppressions. Sound against CLAUDE.md.

### Notes (not blockers)
- **Latent coverage boundary.** `ゔ`/`ヴ` (vu), extended-katakana digraphs (`ファ`→"fua"), and a lone `ー`/`っ` at a string edge would leave kana or produce approximate output. None appear in the current seed (the 374-reading sweep passes), none are ticket step-4/5 requirements, and the design explicitly scoped extended katakana out. If future seed data adds such a reading, the sweep test — which runs only over present seed — would flag it then. Honest gap, not a current defect.

### What I could not check
- I did not personally drive headless Chrome (sandbox blocks it, as the task states). I relied on the orchestrator's saved drive evidence, which the task authorizes. The screenshots exist (`romaji-kanji-romaji.png`, `romaji-vocab-romaji.png`) but I did not visually inspect pixel layout/muting/sizing beyond the className in source and the flow's text/lang assertions.

No processes left running.

VERDICT: PASS+NOTES
