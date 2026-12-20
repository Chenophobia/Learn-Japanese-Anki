import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { at, first } from "../../src/server/db/rows.ts";
import {
  cards,
  chapters,
  reviewLogs,
  units,
  userCards,
  users,
} from "../../src/server/db/schema.ts";
import { userStats } from "../../src/server/stats.ts";
import { HEATMAP_WINDOW_DAYS, heatmapRange } from "../../src/shared/heatmap.ts";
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
  const unit = first(
    db
      .insert(units)
      .values({ chapterId: ch.id, order: 1, title: "U1", kind: "kana", dailyCap: 5 })
      .returning()
      .all(),
  );
  const ids: number[] = [];
  for (let i = 1; i <= 4; i++) {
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
    ids.push(card.id);
  }
  return { db, userId: user.id, ids };
}

function introduce(
  db: ReturnType<typeof createTestDb>,
  userId: number,
  cardId: number,
  over: Partial<typeof userCards.$inferInsert> = {},
) {
  db.insert(userCards)
    .values({
      userId,
      cardId,
      state: 2,
      stability: 5,
      difficulty: 5,
      due: NOW.toISOString(),
      scheduledDays: 5,
      learningSteps: 0,
      reps: 1,
      lapses: 0,
      lastReview: NOW.toISOString(),
      ...over,
    })
    .run();
}

function log(
  db: ReturnType<typeof createTestDb>,
  userId: number,
  cardId: number,
  rating: number,
  at: string,
  state = 2,
) {
  db.insert(reviewLogs)
    .values({
      userId,
      cardId,
      rating,
      reviewedAt: at,
      state,
      stability: 5,
      difficulty: 5,
      scheduledDays: 5,
    })
    .run();
}

describe("userStats", () => {
  it("is all zeros for a fresh user", () => {
    const { db, userId } = fixture();
    const stats = userStats(db, userId, NOW);
    assert.strictEqual(stats.learned, 0);
    assert.strictEqual(stats.mature, 0);
    assert.strictEqual(stats.streak, 0);
    assert.strictEqual(stats.retention, null);
  });

  it("splits learned cards into mature and young", () => {
    const { db, userId, ids } = fixture();
    introduce(db, userId, at(ids, 0), { stability: 30 });
    introduce(db, userId, at(ids, 1), { stability: 3 });
    introduce(db, userId, at(ids, 2), { state: 1, stability: 40 });
    const stats = userStats(db, userId, NOW);
    assert.strictEqual(stats.learned, 3);
    assert.strictEqual(stats.mature, 1);
    assert.strictEqual(stats.young, 2);
  });

  it("computes retention from Review-state reviews only", () => {
    const { db, userId, ids } = fixture();
    log(db, userId, at(ids, 0), 3, "2026-03-10T08:00:00.000Z");
    log(db, userId, at(ids, 1), 1, "2026-03-10T08:01:00.000Z");
    log(db, userId, at(ids, 2), 4, "2026-03-10T08:02:00.000Z");
    log(db, userId, at(ids, 3), 1, "2026-03-10T08:03:00.000Z", 0);
    assert.ok(Math.abs((userStats(db, userId, NOW).retention ?? 0) - 2 / 3) < 1e-5);
  });

  it("counts a streak of consecutive days ending today", () => {
    const { db, userId, ids } = fixture();
    log(db, userId, at(ids, 0), 3, "2026-03-08T20:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-03-09T20:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-03-10T08:00:00.000Z");
    assert.strictEqual(userStats(db, userId, NOW).streak, 3);
  });

  it("keeps the streak alive when today has no reviews yet but yesterday did", () => {
    const { db, userId, ids } = fixture();
    log(db, userId, at(ids, 0), 3, "2026-03-08T20:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-03-09T20:00:00.000Z");
    assert.strictEqual(userStats(db, userId, NOW).streak, 2);
  });

  it("breaks the streak after a missed day", () => {
    const { db, userId, ids } = fixture();
    log(db, userId, at(ids, 0), 3, "2026-03-06T20:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-03-08T20:00:00.000Z");
    assert.strictEqual(userStats(db, userId, NOW).streak, 0);
  });

  it("handles a streak spanning a month boundary", () => {
    const { db, userId, ids } = fixture();
    const feb = new Date("2026-03-01T09:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-02-27T20:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-02-28T20:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-03-01T08:00:00.000Z");
    assert.strictEqual(userStats(db, userId, feb).streak, 3);
  });

  it("counts cards due today and tomorrow", () => {
    const { db, userId, ids } = fixture();
    introduce(db, userId, at(ids, 0), { due: "2026-03-10T06:00:00.000Z" });
    introduce(db, userId, at(ids, 1), { due: "2026-03-10T23:00:00.000Z" });
    introduce(db, userId, at(ids, 2), { due: "2026-03-11T10:00:00.000Z" });
    introduce(db, userId, at(ids, 3), { due: "2026-03-20T10:00:00.000Z" });
    const stats = userStats(db, userId, NOW);
    assert.strictEqual(stats.dueToday, 2);
    assert.strictEqual(stats.dueTomorrow, 1);
  });

  it("buckets reviews by UTC day for the heatmap", () => {
    const { db, userId, ids } = fixture();
    log(db, userId, at(ids, 0), 3, "2026-03-09T23:30:00.000Z");
    log(db, userId, at(ids, 1), 3, "2026-03-10T00:30:00.000Z");
    log(db, userId, at(ids, 2), 3, "2026-03-10T08:00:00.000Z");
    assert.deepStrictEqual(userStats(db, userId, NOW).reviewsByDay, [
      { date: "2026-03-09", count: 1 },
      { date: "2026-03-10", count: 2 },
    ]);
  });

  it("never reviewed has a streak of zero, not a crash", () => {
    const { db, userId } = fixture();
    assert.strictEqual(userStats(db, userId, NOW).streak, 0);
  });

  it("never reviewed has no best streak and an empty accuracy trend", () => {
    const { db, userId } = fixture();
    const stats = userStats(db, userId, NOW);
    assert.strictEqual(stats.bestStreak, 0);
    assert.deepStrictEqual(stats.accuracyByDay, []);
  });

  it("remembers the best streak across a gap that broke the current one", () => {
    const { db, userId, ids } = fixture();
    log(db, userId, at(ids, 0), 3, "2026-02-01T08:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-02-02T08:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-02-03T08:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-02-04T08:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-02-05T08:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-03-09T08:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-03-10T08:00:00.000Z");
    const stats = userStats(db, userId, NOW);
    assert.strictEqual(stats.streak, 2);
    assert.strictEqual(stats.bestStreak, 5);
  });

  it("has a best streak equal to the current one when it has never been broken", () => {
    const { db, userId, ids } = fixture();
    log(db, userId, at(ids, 0), 3, "2026-03-08T20:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-03-09T20:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-03-10T08:00:00.000Z");
    const stats = userStats(db, userId, NOW);
    assert.strictEqual(stats.streak, stats.bestStreak);
    assert.strictEqual(stats.streak, 3);
  });

  it("computes accuracy per day from mixed ratings, skipping days without reviews", () => {
    const { db, userId, ids } = fixture();
    log(db, userId, at(ids, 0), 1, "2026-03-08T08:00:00.000Z");
    log(db, userId, at(ids, 1), 3, "2026-03-08T09:00:00.000Z");
    log(db, userId, at(ids, 2), 4, "2026-03-08T10:00:00.000Z");
    log(db, userId, at(ids, 3), 1, "2026-03-08T11:00:00.000Z");
    log(db, userId, at(ids, 0), 3, "2026-03-10T08:00:00.000Z");
    const stats = userStats(db, userId, NOW);
    assert.deepStrictEqual(stats.accuracyByDay, [
      { date: "2026-03-08", accuracy: 0.5, reviews: 4 },
      { date: "2026-03-10", accuracy: 1, reviews: 1 },
    ]);
  });

  it("keeps only the most recent 30 study days", () => {
    const { db, userId, ids } = fixture();
    for (let i = 0; i < 35; i++) {
      const day = new Date(NOW);
      day.setUTCDate(day.getUTCDate() - i);
      const when = new Date(
        Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 8, 0, 0),
      );
      log(db, userId, at(ids, i % ids.length), 3, when.toISOString());
    }
    const stats = userStats(db, userId, NOW);
    assert.strictEqual(stats.accuracyByDay.length, 30);
    assert.strictEqual(stats.accuracyByDay[0]?.date, "2026-02-09");
    assert.strictEqual(stats.accuracyByDay[29]?.date, "2026-03-10");
  });

  it("resolves a streak longer than the heatmap window", () => {
    const { db, userId, ids } = fixture();
    const totalDays = HEATMAP_WINDOW_DAYS + 5;
    for (let i = 0; i < totalDays; i++) {
      const day = new Date(NOW);
      day.setUTCDate(day.getUTCDate() - i);
      const when = new Date(
        Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 8, 0, 0),
      );
      log(db, userId, at(ids, i % ids.length), 3, when.toISOString());
    }
    const stats = userStats(db, userId, NOW);
    assert.strictEqual(stats.streak, totalDays);

    const pastDays =
      (Date.parse(NOW.toISOString().slice(0, 10)) - Date.parse(heatmapRange(NOW).start)) /
        86_400_000 +
      1;
    assert.strictEqual(stats.reviewsByDay.length, pastDays);
    assert.ok(pastDays <= HEATMAP_WINDOW_DAYS);
  });

  it("still resolves a long streak on a Saturday, when the window has no future columns", () => {
    const saturday = new Date(Date.UTC(2026, 6, 25, 12, 0, 0));
    assert.strictEqual(saturday.getUTCDay(), 6);

    const { db, userId, ids } = fixture();
    const totalDays = HEATMAP_WINDOW_DAYS + 5;
    for (let i = 0; i < totalDays; i++) {
      const day = new Date(saturday);
      day.setUTCDate(day.getUTCDate() - i);
      const when = new Date(
        Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 8, 0, 0),
      );
      log(db, userId, at(ids, i % ids.length), 3, when.toISOString());
    }

    const stats = userStats(db, userId, saturday);
    assert.strictEqual(stats.streak, totalDays);
    assert.strictEqual(stats.reviewsByDay.length, HEATMAP_WINDOW_DAYS);
  });
});
