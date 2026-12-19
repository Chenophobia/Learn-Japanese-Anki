# LJA-9 report: romaji under kanji and vocabulary readings

## What changed and why
`src/shared/romaji.ts` adds `toRomaji(reading: string): string`, a pure
left-to-right scanner over hiragana/katakana readings. Katakana entries are
derived from the hiragana tables by a fixed +0x60 code-point shift rather than
hand-duplicated. It handles っ/ッ gemination (doubling the next mora's
consonant, "t" not "c" before a ch- mora: `きって`→kitte, `まっちゃ`→matcha),
ー vowel repeat (`コーヒー`→koohii), moraic ん/ン (`n'` before a vowel or y:
`きんえん`→kin'en), を→"o", and passthrough of anything that is not kana
(kanji, `/`, `〜`, spaces: `にち / ひ`→"nichi / hi").

`StudyCard.tsx` renders `toRomaji(reading)` under the reading for kanji and
vocab only, via a new `ReadingWithRomaji` helper, `lang="ja-Latn"`, muted and
smaller than the reading. Kana (already has stored `back.romaji`) and grammar
cards are untouched — confirmed by reading the final `BackFace` diff: only
the `kanji` and `vocab` branches changed.

## How I proved it
- `npm run gates` → exits 0 (strict typecheck, biome, no-comments, knip,
  jscpd, all tests). Ran it myself after the implementing subagent reported
  the same, not just taking its word.
- `test/shared/romaji.test.ts`: one assertion per ticket rule-4/5 example,
  plus a sweep over all 374 real kanji+vocab seed readings asserting non-empty
  output with no leftover hiragana/katakana — this is the exact proof the
  ticket's "Proof wanted" section asks for.
- I independently re-ran `toRomaji` by hand against seed readings the test
  doesn't name individually (`しか〜ない`→"shika〜nai", `クレジットカード`→
  "kurejittokaado", `びっくりする`→"bikkurisuru") to sanity-check the sokuon
  and passthrough logic beyond what's in the test file.
- Read every line of the diff (`romaji.ts`, `StudyCard.tsx`, the test, the new
  verify flow, the feature-inventory line) before accepting it.

## Gate failures
None. `npm run gates` passed on the first run I observed.

## One design deviation, resolved deliberately
Two seed kanji readings end in a dangling っ with nothing after it (`ろく /
むっ`, `はち / やっ` — kun'yomi fragments meant to combine with okurigana not
present in the reading field). Passing such a っ through literally would leave
kana in the output, directly failing the ticket's own sweep requirement. A
sokuon at the true end of the string now emits nothing (`むっ`→"mu"); a sokuon
before a non-kana character still passes through literally (not hit by the
seed, but kept for safety). Covered by an explicit test.

## What I could not verify
The browser flow (`tools/verify/flows/romaji.mjs`, new) — headless Chrome
cannot start in this sandbox. It learns the real 日 (kanji) and 食べる (vocab)
seed cards via `recordReview` and asserts Practice shows "nichi / hi" and
"taberu" under `lang="ja-Latn"`, with screenshots. The orchestrator runs
`node tools/verify/drive.mjs all` and saves evidence to
`.verify-evidence/orchestrator-drive.txt`; I have not seen that output.
