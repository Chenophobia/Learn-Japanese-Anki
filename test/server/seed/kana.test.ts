import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hiraganaChapter } from "../../../src/server/seed/hiragana.ts";
import { katakanaChapter } from "../../../src/server/seed/katakana.ts";
import type { SeedChapter } from "../../../src/server/seed/types.ts";

function allCards(chapter: SeedChapter) {
  return chapter.units.flatMap((u) => u.cards);
}

describe("kana chapters", () => {
  it("hiragana has the five expected units", () => {
    assert.deepStrictEqual(
      hiraganaChapter.units.map((u) => u.title),
      ["Base 46", "Dakuten & handakuten", "Combination kana", "Special marks", "First verbs"],
    );
  });

  it("hiragana unit card counts match the curriculum", () => {
    assert.deepStrictEqual(
      hiraganaChapter.units.map((u) => u.cards.length),
      [46, 25, 33, 3, 12],
    );
  });

  it("katakana unit card counts match the curriculum", () => {
    assert.deepStrictEqual(
      katakanaChapter.units.map((u) => u.cards.length),
      [46, 25, 33, 8, 25],
    );
  });

  it("every kana card has a non-empty char, romaji and mnemonic", () => {
    const kanaUnits = [...hiraganaChapter.units, ...katakanaChapter.units].filter(
      (u) => u.kind === "kana",
    );
    for (const unit of kanaUnits) {
      for (const card of unit.cards) {
        assert.ok("char" in card.front && card.front.char);
        assert.ok("romaji" in card.back && card.back.romaji);
        assert.ok("mnemonic" in card.back && card.back.mnemonic);
      }
    }
  });

  it("has no duplicate fronts within a chapter", () => {
    for (const chapter of [hiraganaChapter, katakanaChapter]) {
      const fronts = allCards(chapter).map((c) => JSON.stringify(c.front));
      assert.strictEqual(new Set(fronts).size, fronts.length);
    }
  });
});
