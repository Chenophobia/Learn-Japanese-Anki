import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PracticeChapter } from "../../src/shared/api.ts";
import {
  cardsInPlay,
  encodeTopicSelection,
  learnedTopicIds,
  parseTopicSelection,
  resolveTopicSelection,
  selectedCardIds,
  topicIdsOfKind,
} from "../../src/shared/practice-topics.ts";

const chapters: PracticeChapter[] = [
  {
    id: 1,
    title: "Hiragana",
    topics: [
      { id: 10, title: "Base 46", kind: "kana", learned: 46 },
      { id: 11, title: "Dakuten", kind: "kana", learned: 20 },
    ],
  },
  {
    id: 2,
    title: "Basic Kanji",
    topics: [
      { id: 20, title: "Numbers", kind: "kanji", learned: 10 },
      { id: 21, title: "Food", kind: "vocab", learned: 5 },
    ],
  },
];

describe("learnedTopicIds / topicIdsOfKind", () => {
  it("lists every topic id in course order", () => {
    assert.deepEqual(learnedTopicIds(chapters), [10, 11, 20, 21]);
  });

  it("filters by kind in order", () => {
    assert.deepEqual(topicIdsOfKind(chapters, "kana"), [10, 11]);
    assert.deepEqual(topicIdsOfKind(chapters, "kanji"), [20]);
    assert.deepEqual(topicIdsOfKind(chapters, "grammar"), []);
  });
});

describe("encodeTopicSelection / parseTopicSelection", () => {
  it("dedupes, sorts and round-trips", () => {
    assert.equal(encodeTopicSelection([20, 10, 10, 11]), "10,11,20");
    assert.deepEqual(parseTopicSelection("10,11,20"), [10, 11, 20]);
  });

  it("handles empty input both ways", () => {
    assert.equal(encodeTopicSelection([]), "");
    assert.deepEqual(parseTopicSelection(""), []);
  });

  it("drops garbage without throwing", () => {
    assert.deepEqual(parseTopicSelection("10,abc,,3.5,20, 7 "), [10, 20, 7]);
  });
});

describe("resolveTopicSelection", () => {
  function params(search: string): URLSearchParams {
    return new URLSearchParams(search);
  }

  it("uses an explicit valid topics param", () => {
    assert.deepEqual(resolveTopicSelection(params("?topics=11,20"), chapters, []), [11, 20]);
  });

  it("keeps only learned ids from a mixed topics param", () => {
    assert.deepEqual(resolveTopicSelection(params("?topics=11,999,20"), chapters, []), [11, 20]);
  });

  it("falls to All when an explicit topics param resolves empty, ignoring kind and storage", () => {
    assert.deepEqual(
      resolveTopicSelection(params("?topics=&kind=kanji"), chapters, [10]),
      [10, 11, 20, 21],
    );
    assert.deepEqual(
      resolveTopicSelection(params("?topics=999"), chapters, [10]),
      [10, 11, 20, 21],
    );
  });

  it("maps a legacy kind param to that kind's learned topics", () => {
    assert.deepEqual(resolveTopicSelection(params("?kind=kanji"), chapters, []), [20]);
  });

  it("falls to All for a legacy kind with nothing learned", () => {
    assert.deepEqual(
      resolveTopicSelection(params("?kind=grammar"), chapters, []),
      [10, 11, 20, 21],
    );
  });

  it("uses stored ids filtered to learned when no params", () => {
    assert.deepEqual(resolveTopicSelection(params(""), chapters, [11, 999, 21]), [11, 21]);
  });

  it("falls to All with no params and no stored ids", () => {
    assert.deepEqual(resolveTopicSelection(params(""), chapters, []), [10, 11, 20, 21]);
  });
});

describe("selectedCardIds", () => {
  it("keeps cards whose topic is selected, in input order", () => {
    const cards = [
      { cardId: 100, topicId: 10 },
      { cardId: 101, topicId: 20 },
      { cardId: 102, topicId: 10 },
      { cardId: 103, topicId: 21 },
    ];
    assert.deepEqual(selectedCardIds(cards, [10, 21]), [100, 102, 103]);
    assert.deepEqual(selectedCardIds(cards, []), []);
  });
});

describe("cardsInPlay", () => {
  function weakCard(
    cardId: number,
    topicId: number,
    missCount: number,
    lastMissedAt: string | null,
  ) {
    return { cardId, topicId, missCount, lastMissedAt };
  }

  it("with weak spots off, returns the plain topic selection", () => {
    const cards = [weakCard(1, 10, 0, null), weakCard(2, 10, 3, "2026-01-01")];
    assert.deepEqual(cardsInPlay(cards, [10], false), [1, 2]);
  });

  it("with weak spots on, keeps only cards in the chosen topics with at least one miss", () => {
    const cards = [
      weakCard(1, 10, 0, null),
      weakCard(2, 10, 2, "2026-01-01"),
      weakCard(3, 20, 5, "2026-01-02"),
    ];
    assert.deepEqual(cardsInPlay(cards, [10], true), [2]);
  });

  it("orders by miss count descending, ties broken by most recently missed", () => {
    const cards = [
      weakCard(1, 10, 2, "2026-01-01"),
      weakCard(2, 10, 5, "2026-01-02"),
      weakCard(3, 10, 5, "2026-01-05"),
    ];
    assert.deepEqual(cardsInPlay(cards, [10], true), [3, 2, 1]);
  });

  it("caps the round at the 20 highest weak scores", () => {
    const cards = Array.from({ length: 25 }, (_, i) => weakCard(i, 10, 25 - i, "2026-01-01"));
    const result = cardsInPlay(cards, [10], true);
    assert.equal(result.length, 20);
    assert.deepEqual(
      result,
      Array.from({ length: 20 }, (_, i) => i),
    );
  });
});
