import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PracticeChapter } from "../../src/shared/api.ts";
import {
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
