import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { at, first } from "../../../src/server/db/rows.ts";
import { cards, chapters, units } from "../../../src/server/db/schema.ts";
import { curriculum } from "../../../src/server/seed/index.ts";
import { seedIfEmpty } from "../../../src/server/seed/run.ts";
import { createTestDb } from "../../support/test-db.ts";

describe("seedIfEmpty", () => {
  it("inserts every chapter, unit and card", () => {
    const db = createTestDb();
    seedIfEmpty(db);

    const expectedUnits = curriculum.reduce((n, c) => n + c.units.length, 0);
    const expectedCards = curriculum.reduce(
      (n, c) => n + c.units.reduce((m, u) => m + u.cards.length, 0),
      0,
    );

    assert.strictEqual(db.select().from(chapters).all().length, curriculum.length);
    assert.strictEqual(db.select().from(units).all().length, expectedUnits);
    assert.strictEqual(db.select().from(cards).all().length, expectedCards);
  });

  it("assigns 1-based order within each parent", () => {
    const db = createTestDb();
    seedIfEmpty(db);
    assert.deepStrictEqual(
      db
        .select()
        .from(chapters)
        .all()
        .map((c) => c.order),
      curriculum.map((_, i) => i + 1),
    );
    const firstChapterUnits = db
      .select()
      .from(units)
      .all()
      .filter((u) => u.chapterId === 1);
    assert.deepStrictEqual(
      firstChapterUnits.map((u) => u.order),
      [1, 2, 3, 4, 5],
    );
  });

  it("assigns contiguous 1-based order for units within every chapter, and cards within every unit", () => {
    const db = createTestDb();
    seedIfEmpty(db);
    const allChapters = db.select().from(chapters).all();
    const allUnits = db.select().from(units).all();
    const allCards = db.select().from(cards).all();

    for (const chapter of allChapters) {
      const chapterUnits = allUnits.filter((u) => u.chapterId === chapter.id);
      assert.deepStrictEqual(
        chapterUnits.map((u) => u.order),
        chapterUnits.map((_, i) => i + 1),
      );

      for (const unit of chapterUnits) {
        const unitCards = allCards.filter((c) => c.unitId === unit.id);
        assert.deepStrictEqual(
          unitCards.map((c) => c.order),
          unitCards.map((_, i) => i + 1),
        );
      }
    }
  });

  it("is idempotent — a second call inserts nothing", () => {
    const db = createTestDb();
    seedIfEmpty(db);
    const before = db.select().from(cards).all().length;
    seedIfEmpty(db);
    assert.strictEqual(db.select().from(cards).all().length, before);
  });

  it("is idempotent when the emptiness check runs inside the write transaction", () => {
    const db = createTestDb();
    seedIfEmpty(db);
    const chaptersBefore = db.select().from(chapters).all().length;
    const unitsBefore = db.select().from(units).all().length;
    const cardsBefore = db.select().from(cards).all().length;

    seedIfEmpty(db);
    seedIfEmpty(db);

    assert.strictEqual(db.select().from(chapters).all().length, chaptersBefore);
    assert.strictEqual(db.select().from(units).all().length, unitsBefore);
    assert.strictEqual(db.select().from(cards).all().length, cardsBefore);
  });

  it("stores faces as parseable JSON", () => {
    const db = createTestDb();
    seedIfEmpty(db);
    const head = first(db.select().from(cards).all());
    assert.ok(Object.hasOwn(JSON.parse(head.frontJson), "char"));
  });

  it("round-trips every card front/back exactly against the source curriculum", () => {
    const db = createTestDb();
    seedIfEmpty(db);

    const sourceCards = curriculum.flatMap((chapter) =>
      chapter.units.flatMap((unit) => unit.cards),
    );
    const storedCards = db.select().from(cards).orderBy(cards.id).all();

    assert.strictEqual(storedCards.length, sourceCards.length);
    storedCards.forEach((stored, i) => {
      assert.deepStrictEqual(JSON.parse(stored.frontJson), at(sourceCards, i).front);
      assert.deepStrictEqual(JSON.parse(stored.backJson), at(sourceCards, i).back);
    });
  });
});
