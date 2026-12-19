# LJA-9 design: romaji under kanji and vocabulary readings

## What I found
Kana cards already store romaji as data (`back.romaji`, from the seed) and
render it in `StudyCard.tsx`'s `BackFace`. Kanji/vocab cards only have a
`reading` field in kana; nothing derives romaji today. `StudyCard.tsx` (used
by both Study via `CardStack.tsx` and Practice directly) is the one place that
renders a turned card's reading, inside `ReadingLine`. Readings in the seed
are plain strings: `"にち / ひ"` (kanji, multiple readings joined by `" / "`),
`"たべる"` (vocab), and some contain `〜`, `/`, or stray characters
(`"ひとつ/ふたつ/みっつ"`, `"〜ない"`). None of the current seed readings use
extended katakana loanword digraphs (ファ/ティ/…) or ん before a vowel/y, but
the function must not special-case the seed — it must handle the general
Hepburn rules in the ticket.

## Shapes considered
- Store precomputed romaji in the seed, like kana's `back.romaji` — rejected:
  ticket says "nothing is stored," and seed/schema/migration must not change.
- Split the reading on `/`, romanize each piece, rejoin with `" / "` —
  rejected: unnecessary. A single mora-by-mora scan that passes non-kana
  characters through literally reproduces `" / "`, `〜`, and spaces exactly as
  they appear, so kanji's multi-reading strings need no special-casing.
- **Chosen**: `src/shared/romaji.ts` exporting `toRomaji(reading: string)`.
  Tokenize hiragana+katakana into morae (digraph table for small
  ゃゅょ/ャュョ combos, checked before the single-kana table), then a second
  pass handles っ/ッ (double the next mora's leading consonant, "t" not "c"
  before a ch- mora), ー (repeat the last vowel emitted), ん/ン ("n'" before a
  vowel or y-mora, else "n"), を/ヲ ("o", overriding the usual "wo"), and any
  character outside both kana tables (kanji, punctuation, space, 〜, /) passed
  through unchanged. Katakana entries are derived from the hiragana table by
  the fixed +0x60 code-point offset instead of being hand-duplicated.

## Files touched
`src/shared/romaji.ts` (new) + `test/shared/romaji.test.ts` (new, covering
every rule in ticket steps 4–5 plus a sweep over every kanji/vocab reading in
the seed asserting no kana or empty output survives); `StudyCard.tsx` (render
romaji under the reading for kanji/vocab, `lang="ja-Latn"`, smaller/muted;
kana/grammar untouched); a new `tools/verify/flows/romaji.mjs` flow (learns
the known 日 kanji card and 食べる vocab card directly via `recordReview`,
checks Practice shows "nichi / hi" and "taberu" under the reading, screenshots
both); `docs/react-rebuild/feature-inventory.md`.

## Risks
- Getting the っ+ち exception (matcha) and ん+vowel/y apostrophe rule wrong is
  easy to miss without the exact ticket examples as tests — the test file
  must assert every example literally, not just "doesn't crash."
- I can't run the browser flow in this sandbox; the orchestrator runs
  `drive.mjs all` after and saves screenshots/log to `.verify-evidence/`.
- Rendering must not disturb LJA-6/LJA-8 behaviour (audio, ReadingLine layout) —
  the new line is a sibling added after `ReadingLine`, not inside it.
