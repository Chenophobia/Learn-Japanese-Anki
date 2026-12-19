import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Rating } from "ts-fsrs";
import { at, first } from "../../src/server/db/rows.ts";
import { cards, chapters, units, userCards, users } from "../../src/server/db/schema.ts";
import { chapterProgress } from "../../src/server/progress.ts";
import { recordReview } from "../../src/server/queue.ts";
import { createTestDb } from "../support/test-db.ts";

const NOW = new Date("2026-03-10T09:00:00.000Z");

function fixture() {
  const db = createTestDb();
  const user = first(
    db
      .insert(users)
      .values({ username: "u", passwordHash: "x", createdAt: NOW.toISOString() })
      .returning()
      .all(),
  );
  const ch = first(
    db.insert(chapters).values({ order: 1, title: "Ch1", kind: "kana" }).returning().all(),
  );
  const u1 = first(
    db
      .insert(units)
      .values({ chapterId: ch.id, order: 1, title: "U1", kind: "kana", dailyCap: 5 })
      .returning()
      .all(),
  );
  const u2 = first(
    db
      .insert(units)
      .values({ chapterId: ch.id, order: 2, title: "U2", kind: "kana", dailyCap: 5 })
      .returning()
      .all(),
  );
  const made: Record<number, number[]> = { [u1.id]: [], [u2.id]: [] };
  for (const unit of [u1, u2]) {
    for (let i = 1; i <= 2; i++) {
      const card = first(
        db
          .insert(cards)
          .values({
            unitId: unit.id,
            order: i,
            frontJson: '{"char":"あ"}',
            backJson: '{"romaji":"a","mnemonic":"m"}',
          })
          .returning()
          .all(),
      );
      at(made, unit.id).push(card.id);
    }
  }
  return { db, userId: user.id, ch, u1, u2, made };
}

describe("chapterProgress", () => {
  it("reports zero progress and marks the first unit current", () => {
    const { db, userId, u1, u2 } = fixture();
    const chapter = first(chapterProgress(db, userId));
    assert.strictEqual(chapter.total, 4);
    assert.strictEqual(chapter.introduced, 0);
    assert.deepStrictEqual(
      chapter.units.map((u) => u.status),
      ["current", "locked"],
    );
    assert.deepStrictEqual(
      chapter.units.map((u) => u.id),
      [u1.id, u2.id],
    );
    assert.strictEqual(at(chapter.units, 0).total, 2);
  });

  it("counts introduced cards", () => {
    const { db, userId, u1, made } = fixture();
    recordReview(db, userId, at(at(made, u1.id), 0), Rating.Good, NOW);
    const chapter = first(chapterProgress(db, userId));
    assert.strictEqual(chapter.introduced, 1);
    assert.strictEqual(at(chapter.units, 0).introduced, 1);
  });

  it("marks a fully introduced unit done and advances current", () => {
    const { db, userId, u1, made } = fixture();
    for (const id of at(made, u1.id)) recordReview(db, userId, id, Rating.Good, NOW);
    const chapter = first(chapterProgress(db, userId));
    assert.deepStrictEqual(
      chapter.units.map((u) => u.status),
      ["done", "current"],
    );
  });

  it("counts a card as mature only at stability >= 21 in Review state", () => {
    const { db, userId, u1, made } = fixture();
    recordReview(db, userId, at(at(made, u1.id), 0), Rating.Easy, NOW);
    db.update(userCards).set({ state: 2, stability: 20.9 }).run();
    assert.strictEqual(at(at(chapterProgress(db, userId), 0).units, 0).mature, 0);
    db.update(userCards).set({ state: 2, stability: 21 }).run();
    assert.strictEqual(at(at(chapterProgress(db, userId), 0).units, 0).mature, 1);
    db.update(userCards).set({ state: 3, stability: 40 }).run();
    assert.strictEqual(at(at(chapterProgress(db, userId), 0).units, 0).mature, 0);
  });

  it("marks every unit done when the curriculum is finished", () => {
    const { db, userId, u1, u2, made } = fixture();
    for (const id of [...at(made, u1.id), ...at(made, u2.id)])
      recordReview(db, userId, id, Rating.Good, NOW);
    const chapter = first(chapterProgress(db, userId));
    assert.deepStrictEqual(
      chapter.units.map((u) => u.status),
      ["done", "done"],
    );
  });

  it("exposes each chapter kind so the map can draw track headings", () => {
    const { db, userId } = fixture();

    const vocabCh = first(
      db.insert(chapters).values({ order: 2, title: "Ch2", kind: "vocab" }).returning().all(),
    );
    const u3 = first(
      db
        .insert(units)
        .values({ chapterId: vocabCh.id, order: 1, title: "U3", kind: "vocab", dailyCap: 8 })
        .returning()
        .all(),
    );
    db.insert(cards)
      .values({
        unitId: u3.id,
        order: 1,
        frontJson: '{"word":"猫"}',
        backJson: '{"reading":"ねこ","meaning":"cat","example_sentence":"e"}',
      })
      .run();

    assert.deepStrictEqual(
      chapterProgress(db, userId).map((c) => c.kind),
      ["kana", "vocab"],
    );
  });
});
