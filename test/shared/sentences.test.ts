import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { grammarUnits } from "../../src/server/seed/grammar.ts";
import type { SeedUnit } from "../../src/server/seed/types.ts";
import { vocabUnits } from "../../src/server/seed/vocab.ts";
import type { CardFaces } from "../../src/shared/cards.ts";
import { splitExample } from "../../src/shared/example-text.ts";
import {
  buildSentenceTilePool,
  sentenceAnswerCorrect,
  sentencePool,
  splitSentenceTiles,
} from "../../src/shared/sentences.ts";

function fixedRng(values: readonly number[]): () => number {
  let i = 0;
  return () => {
    const value = values[i % values.length];
    i++;
    return value ?? 0;
  };
}

type Card = CardFaces & { cardId: number };

function vocab(cardId: number, word: string, sentence: string): Card {
  return {
    cardId,
    unitKind: "vocab",
    front: { word },
    back: { reading: "", meaning: "", example_sentence: sentence },
  };
}

function grammar(cardId: number, pattern: string, sentence: string): Card {
  return {
    cardId,
    unitKind: "grammar",
    front: { pattern },
    back: { meaning: "", example: sentence },
  };
}

function kana(cardId: number, char: string): Card {
  return { cardId, unitKind: "kana", front: { char }, back: { romaji: "", mnemonic: "" } };
}

describe("splitSentenceTiles", () => {
  const cases: [string, string[]][] = [
    ["毎朝七時に起きます。", ["毎朝七時に", "起きます"]],
    ["朝ご飯を食べます。", ["朝ご飯を", "食べます"]],
    ["食べてから歯を磨きます。", ["食べてから", "歯を", "磨きます"]],
    ["仕事が終わった後で映画を見ます。", ["仕事が", "終わった後で", "映画を", "見ます"]],
    ["ごはんをたべる。", ["ごはんを", "たべる"]],
    ["にほんごをはなす。", ["にほんごを", "はなす"]],
  ];

  for (const [sentence, expected] of cases) {
    it(`splits "${sentence}"`, () => {
      assert.deepEqual(splitSentenceTiles(sentence), expected);
    });
  }
});

const KANJI_OR_KATAKANA = /[一-鿿゠-ヿ]/;

function cutsARun(tiles: readonly string[]): boolean {
  for (let i = 0; i < tiles.length - 1; i++) {
    const last = tiles[i]?.slice(-1) ?? "";
    const first = tiles[i + 1]?.slice(0, 1) ?? "";
    if (KANJI_OR_KATAKANA.test(last) && KANJI_OR_KATAKANA.test(first)) return true;
  }
  return false;
}

function seedSentences(units: SeedUnit[]): string[] {
  const out: string[] = [];
  for (const unit of units) {
    for (const card of unit.cards) {
      const back = card.back;
      if ("example_sentence" in back) out.push(splitExample(back.example_sentence).japanese);
      else if ("example" in back) out.push(splitExample(back.example).japanese);
    }
  }
  return out;
}

describe("splitSentenceTiles over the real seed", () => {
  const sentences = [...seedSentences(vocabUnits), ...seedSentences(grammarUnits)];

  it("has sentences to sweep", () => {
    assert.ok(sentences.length > 0);
  });

  for (const sentence of sentences) {
    it(`tiles "${sentence}" safely`, () => {
      const tiles = splitSentenceTiles(sentence);
      const body = sentence.replace(/[。！？]+$/u, "");
      assert.ok(
        tiles.every((tile) => tile.length > 0),
        `empty tile from "${sentence}"`,
      );
      assert.ok(!cutsARun(tiles), `a tile cut a kanji/katakana run in "${sentence}"`);
      assert.equal(tiles.join(""), body, `tiles did not rejoin "${sentence}"`);
    });
  }
});

describe("sentencePool", () => {
  const allCards: Card[] = [
    kana(1, "あ"),
    vocab(10, "起きる", "毎朝七時に起きます。(I wake up at 7 every morning.)"),
    vocab(11, "こんにちは", "こんにちは。(Hello.)"),
    grammar(20, "〜てから", "食べてから歯を磨きます。(After eating, I brush my teeth.)"),
  ];

  it("excludes kana cards and cards with fewer than two tiles", () => {
    const pool = sentencePool(allCards, [1, 10, 11, 20]);
    assert.deepEqual(
      pool.map((item) => item.cardId),
      [10, 20],
    );
  });

  it("only includes cards within the candidate ids, even when another card would qualify", () => {
    const pool = sentencePool(allCards, [20]);
    assert.deepEqual(
      pool.map((item) => item.cardId),
      [20],
    );
  });

  it("carries the split tiles and the English gloss", () => {
    const pool = sentencePool(allCards, [10]);
    assert.deepEqual(pool[0]?.tiles, ["毎朝七時に", "起きます"]);
    assert.equal(pool[0]?.english, "I wake up at 7 every morning.");
  });
});

describe("buildSentenceTilePool", () => {
  const item = vocab(1, "起きる", "毎朝七時に起きます。(x)");
  const other1 = vocab(2, "寝る", "十一時に寝ます。(x)");
  const other2 = grammar(3, "〜てから", "食べてから歯を磨きます。(x)");
  const pool = sentencePool([item, other1, other2], [1, 2, 3]);
  const [sentenceItem, sentenceOther1, sentenceOther2] = pool;

  it("mixes in two tiles when at least two other sentences are in play", () => {
    if (!sentenceItem || !sentenceOther1 || !sentenceOther2) throw new Error("fixture missing");
    const tiles = buildSentenceTilePool(sentenceItem, pool, fixedRng([0]));
    assert.equal(tiles.length, sentenceItem.tiles.length + 2);
    assert.equal(tiles.filter((tile) => tile.fromAnswer).length, sentenceItem.tiles.length);
  });

  it("never mixes in a tile with the same text as an answer tile", () => {
    if (!sentenceItem) throw new Error("fixture missing");
    const tiles = buildSentenceTilePool(sentenceItem, pool, fixedRng([0, 0.9, 0.1, 0.5]));
    const answerTexts = new Set(sentenceItem.tiles);
    for (const tile of tiles.filter((t) => !t.fromAnswer)) {
      assert.ok(!answerTexts.has(tile.text));
    }
  });

  it("mixes in fewer tiles when fewer other sentences are in play", () => {
    if (!sentenceItem) throw new Error("fixture missing");
    const tiles = buildSentenceTilePool(sentenceItem, [sentenceItem], fixedRng([0]));
    assert.equal(tiles.length, sentenceItem.tiles.length);
  });
});

describe("sentenceAnswerCorrect", () => {
  const tiles = [
    { id: 0, text: "を", fromAnswer: true },
    { id: 1, text: "歯", fromAnswer: true },
    { id: 2, text: "を", fromAnswer: true },
    { id: 3, text: "磨きます", fromAnswer: true },
  ];

  it("accepts the right text joined in order, with repeated tiles interchangeable", () => {
    assert.ok(sentenceAnswerCorrect(tiles, [1, 0, 2, 3], ["歯", "を", "を", "磨きます"]));
    assert.ok(sentenceAnswerCorrect(tiles, [1, 2, 0, 3], ["歯", "を", "を", "磨きます"]));
  });

  it("rejects a wrong order", () => {
    assert.ok(!sentenceAnswerCorrect(tiles, [0, 1, 2, 3], ["歯", "を", "を", "磨きます"]));
  });
});
