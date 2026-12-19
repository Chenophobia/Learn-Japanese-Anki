import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { eq } from "drizzle-orm";
import type { Db } from "../../../src/server/db/connect.ts";
import { at, first } from "../../../src/server/db/rows.ts";
import { cards, chapters, units, userCards, users } from "../../../src/server/db/schema.ts";
import { curriculum } from "../../../src/server/seed/index.ts";
import { seedIfEmpty } from "../../../src/server/seed/run.ts";
import { syncCurriculumTitles } from "../../../src/server/seed/sync-titles.ts";
import { createTestDb } from "../../support/test-db.ts";

function seededWithOldTitles(): Db {
  const db = createTestDb();
  seedIfEmpty(db);
  db.update(chapters).set({ title: "Old Chapter" }).where(eq(chapters.order, 1)).run();
  const head = first(db.select().from(units).orderBy(units.id).limit(1).all());
  db.update(units).set({ title: "Base gojuon" }).where(eq(units.id, head.id)).run();
  return db;
}

describe("syncCurriculumTitles", () => {
  it("rewrites stale titles to match the curriculum", () => {
    const db = seededWithOldTitles();

    const result = syncCurriculumTitles(db);

    assert.deepStrictEqual(result, { status: "synced", renamed: 2 });
    const chapter = first(db.select().from(chapters).orderBy(chapters.order).limit(1).all());
    assert.strictEqual(chapter.title, "Hiragana");
    const unit = first(db.select().from(units).orderBy(units.id).limit(1).all());
    assert.strictEqual(unit.title, "Base 46");
  });

  it("leaves a freshly seeded database alone", () => {
    const db = createTestDb();
    seedIfEmpty(db);

    assert.deepStrictEqual(syncCurriculumTitles(db), { status: "synced", renamed: 0 });
  });

  it("is idempotent — the second run writes nothing", () => {
    const db = seededWithOldTitles();

    assert.deepStrictEqual(syncCurriculumTitles(db), { status: "synced", renamed: 2 });
    assert.deepStrictEqual(syncCurriculumTitles(db), { status: "synced", renamed: 0 });
  });

  it("preserves study progress and card identity", () => {
    const db = seededWithOldTitles();
    const user = first(
      db
        .insert(users)
        .values({ username: "a", passwordHash: "x", createdAt: "2026-08-02T00:00:00Z" })
        .returning()
        .all(),
    );
    const before = db.select().from(cards).orderBy(cards.id).all();
    db.insert(userCards)
      .values({
        userId: user.id,
        cardId: at(before, 0).id,
        state: 2,
        stability: 12.5,
        difficulty: 5.1,
        due: "2026-08-09T00:00:00Z",
        scheduledDays: 7,
        learningSteps: 0,
        reps: 4,
        lapses: 1,
        lastReview: "2026-08-02T00:00:00Z",
      })
      .run();

    syncCurriculumTitles(db);

    assert.deepStrictEqual(db.select().from(cards).orderBy(cards.id).all(), before);
    const progress = db.select().from(userCards).all();
    assert.strictEqual(progress.length, 1);
    const kept = at(progress, 0);
    assert.deepStrictEqual(
      { cardId: kept.cardId, stability: kept.stability, reps: kept.reps },
      { cardId: at(before, 0).id, stability: 12.5, reps: 4 },
    );
  });

  it("writes nothing when the chapter count has diverged", () => {
    const db = seededWithOldTitles();
    const extra = first(
      db
        .insert(chapters)
        .values({ order: curriculum.length + 1, title: "Extra", kind: "grammar" })
        .returning()
        .all(),
    );

    const result = syncCurriculumTitles(db);

    assert.strictEqual(result.status, "skipped");
    const chapter = first(db.select().from(chapters).orderBy(chapters.order).limit(1).all());
    assert.strictEqual(chapter.title, "Old Chapter");
    assert.strictEqual(extra.title, "Extra");
  });

  it("writes nothing when a chapter has gained a unit", () => {
    const db = seededWithOldTitles();
    const head = first(db.select().from(chapters).orderBy(chapters.order).limit(1).all());
    const existing = db.select().from(units).where(eq(units.chapterId, head.id)).all();
    db.insert(units)
      .values({
        chapterId: head.id,
        order: existing.length + 1,
        title: "Bonus",
        kind: "kana",
        dailyCap: 5,
      })
      .run();

    const result = syncCurriculumTitles(db);

    assert.strictEqual(result.status, "skipped");
    const unit = first(db.select().from(units).orderBy(units.id).limit(1).all());
    assert.strictEqual(unit.title, "Base gojuon");
  });

  it("writes nothing when unit order values have gaps", () => {
    const db = seededWithOldTitles();
    const last = first(db.select().from(units).orderBy(units.id).limit(1).all());
    db.update(units).set({ order: 99 }).where(eq(units.id, last.id)).run();

    const result = syncCurriculumTitles(db);

    assert.strictEqual(result.status, "skipped");
    assert.ok(result.status === "skipped" && result.reason.includes("1..n"));
  });

  it("skips an empty database without complaint", () => {
    assert.deepStrictEqual(syncCurriculumTitles(createTestDb()), {
      status: "skipped",
      reason: "empty database",
    });
  });
});
