import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AudioManifest } from "../../src/shared/card-audio.ts";
import type { CardFaces } from "../../src/shared/cards.ts";
import { buildListeningChoices, englishAnswer, listeningPool } from "../../src/shared/listening.ts";

function fixedRng(values: readonly number[]): () => number {
  let i = 0;
  return () => {
    const value = values[i % values.length];
    i++;
    return value ?? 0;
  };
}

type Card = CardFaces & { cardId: number };

function kana(cardId: number, char: string, romaji: string): Card {
  return { cardId, unitKind: "kana", front: { char }, back: { romaji, mnemonic: "" } };
}

function vocab(cardId: number, word: string, meaning: string): Card {
  return {
    cardId,
    unitKind: "vocab",
    front: { word },
    back: { reading: "", meaning, example_sentence: "" },
  };
}

describe("englishAnswer", () => {
  it("is the romaji for a kana card", () => {
    assert.equal(
      englishAnswer({
        unitKind: "kana",
        front: { char: "あ" },
        back: { romaji: "a", mnemonic: "x" },
      }),
      "a",
    );
  });

  it("is the meaning for a vocab card", () => {
    assert.equal(
      englishAnswer({
        unitKind: "vocab",
        front: { word: "水" },
        back: { reading: "みず", meaning: "water", example_sentence: "水を飲む。" },
      }),
      "water",
    );
  });

  it("is the part after the em dash for a kanji card", () => {
    assert.equal(
      englishAnswer({
        unitKind: "kanji",
        front: { char: "日" },
        back: { meaning: "day, sun", reading: "にち / ひ", example_word: "日本 (にほん — Japan)" },
      }),
      "Japan",
    );
  });

  it("is the whole parenthetical for a grammar card", () => {
    assert.equal(
      englishAnswer({
        unitKind: "grammar",
        front: { pattern: "〜てから" },
        back: {
          meaning: "after doing (then …)",
          example: "食べてから歯を磨きます。(After eating, I brush my teeth.)",
        },
      }),
      "After eating, I brush my teeth.",
    );
  });
});

describe("listeningPool", () => {
  const allCards: Card[] = [
    kana(10, "あ", "a"),
    kana(11, "い", "i"),
    kana(12, "う", "u"),
    kana(13, "え", "e"),
    kana(14, "お", "o"),
    vocab(20, "水", "water"),
    vocab(21, "火", "fire"),
    vocab(22, "木", "tree"),
  ];
  const manifest: AudioManifest = {
    voice: "Test",
    recordings: {
      あ: "a.m4a",
      い: "i.m4a",
      う: "u.m4a",
      え: "e.m4a",
      水: "mizu.m4a",
      火: "hi.m4a",
      木: "ki.m4a",
    },
  };

  it("includes a card whose kind is eligible and which has a recording", () => {
    assert.deepEqual(listeningPool(allCards, manifest, [10, 11, 12, 13]), [10, 11, 12, 13]);
  });

  it("excludes a card with no recording even when its kind is eligible", () => {
    assert.deepEqual(listeningPool(allCards, manifest, [14]), []);
  });

  it("excludes a whole kind with fewer than four distinct answers even with recordings", () => {
    assert.deepEqual(listeningPool(allCards, manifest, [20, 21, 22]), []);
  });

  it("computes eligibility over the full card list, not the candidate subset", () => {
    assert.deepEqual(listeningPool(allCards, manifest, [10, 11]), [10, 11]);
  });

  it("returns candidates in the order they appear in the full list", () => {
    assert.deepEqual(listeningPool(allCards, manifest, [13, 10, 12]), [10, 12, 13]);
  });
});

describe("buildListeningChoices", () => {
  it("returns one correct and three distinct wrong choices, none equal to the right one", () => {
    const item = kana(1, "あ", "a");
    const allCards: Card[] = [
      item,
      kana(2, "い", "i"),
      kana(3, "う", "u"),
      kana(4, "え", "e"),
      kana(5, "お", "o"),
    ];
    const choices = buildListeningChoices(item, allCards, Math.random);
    assert.equal(choices.length, 4);
    assert.equal(choices.filter((c) => c.correct).length, 1);
    const correct = choices.find((c) => c.correct);
    assert.equal(correct?.text, "a");
    const texts = choices.map((c) => c.text);
    assert.equal(new Set(texts).size, 4);
    for (const choice of choices.filter((c) => !c.correct)) {
      assert.notEqual(choice.text, "a");
    }
  });

  it("picks wrong answers and orders the four with the passed rng", () => {
    const item = vocab(1, "水", "water");
    const allCards: Card[] = [
      item,
      vocab(2, "火", "fire"),
      vocab(3, "木", "tree"),
      vocab(4, "金", "gold"),
    ];
    const choices = buildListeningChoices(item, allCards, fixedRng([0, 0, 0, 0, 0]));
    assert.deepEqual(
      choices.map((c) => c.text),
      ["tree", "gold", "fire", "water"],
    );
    assert.deepEqual(
      choices.map((c) => c.correct),
      [false, false, false, true],
    );
  });
});
