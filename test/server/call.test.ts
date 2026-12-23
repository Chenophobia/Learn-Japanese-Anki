import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { callInstructions, studiedWords } from "../../src/server/call.ts";
import { addUser, studyCard } from "../support/studied-cards.ts";
import { createTestDb } from "../support/test-db.ts";

const MAX_BYTES = 16_384;

describe("studiedWords", () => {
  it("lists only this learner's vocabulary and grammar, the most recently reviewed first", () => {
    const db = createTestDb();
    const learner = addUser(db, "learner");
    const other = addUser(db, "other");
    studyCard(db, learner, "vocab", "水", "2026-03-01T09:00:00.000Z");
    studyCard(db, learner, "grammar", "〜ている", "2026-03-03T09:00:00.000Z");
    studyCard(db, learner, "vocab", "駅", "2026-03-02T09:00:00.000Z");
    studyCard(db, learner, "kana", "あ", "2026-03-04T09:00:00.000Z");
    studyCard(db, other, "vocab", "火", "2026-03-05T09:00:00.000Z");

    assert.deepEqual(studiedWords(db, learner), ["〜ている", "駅", "水"]);
  });
});

describe("callInstructions", () => {
  it("does not mention studied words when there are none", () => {
    assert.doesNotMatch(callInstructions([]), /has studied/);
  });

  it("keeps every word while they fit", () => {
    assert.match(callInstructions(["水", "駅", "〜ている"]), / 水, 駅, 〜ている,\n/);
  });

  it("drops the oldest words, whole, to stay within the service's limit", () => {
    const words = Array.from({ length: 5000 }, (_, index) => `言葉${index}`);
    const text = callInstructions(words);
    const bytes = Buffer.byteLength(text);
    assert.ok(bytes <= MAX_BYTES && bytes > MAX_BYTES - 20, `${bytes} bytes`);

    const kept = text.match(/言葉\d+/g) ?? [];
    assert.deepEqual(kept, words.slice(0, kept.length));
    assert.match(text, new RegExp(` ${kept.at(-1)},\n`));
  });
});
