import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { and, eq } from "drizzle-orm";
import { at, first } from "../../src/server/db/rows.ts";
import { cards, chapters, units, userCards, users } from "../../src/server/db/schema.ts";
import {
  currentUnitId,
  nextDueTime,
  nextQueueItem,
  queueCounts,
  recordReview,
} from "../../src/server/queue.ts";
import { Rating } from "../../src/server/scheduler.ts";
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

  const ch1 = first(
    db.insert(chapters).values({ order: 1, title: "Ch1", kind: "kana" }).returning().all(),
  );
  const ch2 = first(
    db.insert(chapters).values({ order: 2, title: "Ch2", kind: "kana" }).returning().all(),
  );
  const u1 = first(
    db
      .insert(units)
      .values({ chapterId: ch1.id, order: 1, title: "U1", kind: "kana", dailyCap: 2 })
      .returning()
      .all(),
  );
  const u2 = first(
    db
      .insert(units)
      .values({ chapterId: ch1.id, order: 2, title: "U2", kind: "kana", dailyCap: 2 })
      .returning()
      .all(),
  );
  const u3 = first(
    db
      .insert(units)
      .values({ chapterId: ch2.id, order: 1, title: "U3", kind: "kana", dailyCap: 2 })
      .returning()
      .all(),
  );

  const made: Record<number, number[]> = { [u1.id]: [], [u2.id]: [], [u3.id]: [] };
  for (const unit of [u1, u2, u3]) {
    for (let i = 1; i <= 3; i++) {
      const card = first(
        db
          .insert(cards)
          .values({
            unitId: unit.id,
            order: i,
            frontJson: JSON.stringify({ char: `${unit.title}-${i}` }),
            backJson: JSON.stringify({ romaji: "x", mnemonic: "y" }),
          })
          .returning()
          .all(),
      );
      at(made, unit.id).push(card.id);
    }
  }
  return { db, userId: user.id, u1, u2, u3, made };
}

describe("currentUnitId", () => {
  it("is the first unit when nothing is introduced", () => {
    const { db, userId, u1 } = fixture();
    assert.strictEqual(currentUnitId(db, userId), u1.id);
  });

  it("advances only once every card in a unit is introduced", () => {
    const { db, userId, u1, u2, made } = fixture();
    recordReview(db, userId, at(at(made, u1.id), 0), Rating.Good, NOW);
    recordReview(db, userId, at(at(made, u1.id), 1), Rating.Good, NOW);
    assert.strictEqual(currentUnitId(db, userId), u1.id);
    recordReview(db, userId, at(at(made, u1.id), 2), Rating.Again, NOW);
    assert.strictEqual(currentUnitId(db, userId), u2.id);
  });

  it("crosses chapter boundaries in global order", () => {
    const { db, userId, u1, u2, u3, made } = fixture();
    for (const id of [...at(made, u1.id), ...at(made, u2.id)])
      recordReview(db, userId, id, Rating.Good, NOW);
    assert.strictEqual(currentUnitId(db, userId), u3.id);
  });

  it("is null when the curriculum is exhausted", () => {
    const { db, userId, u1, u2, u3, made } = fixture();
    for (const id of [...at(made, u1.id), ...at(made, u2.id), ...at(made, u3.id)])
      recordReview(db, userId, id, Rating.Good, NOW);
    assert.strictEqual(currentUnitId(db, userId), null);
  });
});

describe("queueCounts", () => {
  it("offers new cards up to the unit daily cap", () => {
    const { db, userId } = fixture();
    assert.strictEqual(queueCounts(db, userId, NOW).newAvailable, 2);
  });

  it("decrements the cap as cards are introduced today", () => {
    const { db, userId, u1, made } = fixture();
    recordReview(db, userId, at(at(made, u1.id), 0), Rating.Good, NOW);
    assert.strictEqual(queueCounts(db, userId, NOW).newAvailable, 1);
    recordReview(db, userId, at(at(made, u1.id), 1), Rating.Good, NOW);
    assert.strictEqual(queueCounts(db, userId, NOW).newAvailable, 0);
  });

  it("resets the cap the next day", () => {
    const { db, userId, u1, made } = fixture();
    recordReview(db, userId, at(at(made, u1.id), 0), Rating.Good, NOW);
    recordReview(db, userId, at(at(made, u1.id), 1), Rating.Good, NOW);
    const tomorrow = new Date("2026-03-11T09:00:00.000Z");
    assert.strictEqual(queueCounts(db, userId, tomorrow).newAvailable, 1);
  });

  it("counts due reviews across every introduced unit", () => {
    const { db, userId, u1, u2, made } = fixture();
    recordReview(db, userId, at(at(made, u1.id), 0), Rating.Again, NOW);
    recordReview(db, userId, at(at(made, u2.id), 0), Rating.Again, NOW);
    const later = new Date("2026-03-11T09:00:00.000Z");
    assert.strictEqual(queueCounts(db, userId, later).due, 2);
  });
});

describe("nextQueueItem", () => {
  it("serves a due review before a new card", () => {
    const { db, userId, u1, made } = fixture();
    recordReview(db, userId, at(at(made, u1.id), 0), Rating.Again, NOW);
    const later = new Date("2026-03-11T09:00:00.000Z");
    const item = nextQueueItem(db, userId, later);
    assert.strictEqual(item?.cardId, at(at(made, u1.id), 0));
    assert.strictEqual(item?.isNew, false);
  });

  it("serves new cards in card order when nothing is due", () => {
    const { db, userId, u1, made } = fixture();
    const item = nextQueueItem(db, userId, NOW);
    assert.strictEqual(item?.cardId, at(at(made, u1.id), 0));
    assert.strictEqual(item?.isNew, true);
    assert.strictEqual(item?.unitKind, "kana");
  });

  it("returns null when the cap is spent and nothing is due", () => {
    const { db, userId, u1, made } = fixture();
    recordReview(db, userId, at(at(made, u1.id), 0), Rating.Easy, NOW);
    recordReview(db, userId, at(at(made, u1.id), 1), Rating.Easy, NOW);
    assert.strictEqual(nextQueueItem(db, userId, NOW), null);
  });

  it("never pulls a new card from a later unit", () => {
    const { db, userId, u1, u2, made } = fixture();
    for (const id of at(made, u1.id)) recordReview(db, userId, id, Rating.Easy, NOW);
    const item = nextQueueItem(db, userId, NOW);
    assert.strictEqual(item === null || at(made, u2.id).includes(item.cardId), true);
  });

  it("surfaces a due review from an earlier unit while the current unit is in a later chapter", () => {
    const { db, userId, u1, u2, u3, made } = fixture();

    recordReview(db, userId, at(at(made, u1.id), 0), Rating.Again, NOW);

    recordReview(db, userId, at(at(made, u1.id), 1), Rating.Easy, NOW);
    recordReview(db, userId, at(at(made, u1.id), 2), Rating.Easy, NOW);
    for (const id of at(made, u2.id)) recordReview(db, userId, id, Rating.Easy, NOW);
    assert.strictEqual(currentUnitId(db, userId), u3.id);

    const later = new Date("2026-03-11T09:00:00.000Z");
    const item = nextQueueItem(db, userId, later);
    assert.strictEqual(item?.cardId, at(at(made, u1.id), 0));
    assert.strictEqual(item?.unitId, u1.id);
    assert.strictEqual(item?.isNew, false);
  });
});

describe("daily cap composes across unit boundaries", () => {
  function twoCardUnitsFixture(dailyCaps: [number, number] = [2, 2]) {
    const db = createTestDb();
    const user = first(
      db
        .insert(users)
        .values({ username: "u2", passwordHash: "x", createdAt: NOW.toISOString() })
        .returning()
        .all(),
    );
    const ch = first(
      db.insert(chapters).values({ order: 1, title: "Ch", kind: "kana" }).returning().all(),
    );
    const u1 = first(
      db
        .insert(units)
        .values({
          chapterId: ch.id,
          order: 1,
          title: "U1",
          kind: "kana",
          dailyCap: at(dailyCaps, 0),
        })
        .returning()
        .all(),
    );
    const u2 = first(
      db
        .insert(units)
        .values({
          chapterId: ch.id,
          order: 2,
          title: "U2",
          kind: "kana",
          dailyCap: at(dailyCaps, 1),
        })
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
              frontJson: JSON.stringify({ char: `${unit.title}-${i}` }),
              backJson: JSON.stringify({ romaji: "x", mnemonic: "y" }),
            })
            .returning()
            .all(),
        );
        at(made, unit.id).push(card.id);
      }
    }
    return { db, userId: user.id, u1, u2, made };
  }

  it("does not grant a fresh allowance when the current unit finishes mid-day", () => {
    const { db, userId, u1, u2 } = twoCardUnitsFixture([2, 2]);

    for (let i = 0; i < 2; i++) {
      const item = nextQueueItem(db, userId, NOW);
      assert.strictEqual(item?.unitId, u1.id);
      assert.strictEqual(item?.isNew, true);
      assert.ok(item);
      recordReview(db, userId, item.cardId, Rating.Easy, NOW);
    }

    assert.strictEqual(currentUnitId(db, userId), u2.id);

    assert.strictEqual(queueCounts(db, userId, NOW).newAvailable, 0);
    assert.strictEqual(nextQueueItem(db, userId, NOW), null);

    const tomorrow = new Date("2026-03-11T09:00:00.000Z");
    assert.strictEqual(queueCounts(db, userId, tomorrow).newAvailable, 2);
    const tomorrowItem = nextQueueItem(db, userId, tomorrow);
    assert.strictEqual(tomorrowItem?.unitId, u2.id);
    assert.strictEqual(tomorrowItem?.isNew, true);
  });

  it("floors newAvailable at zero when rolling into a unit with a smaller cap than already spent", () => {
    const { db, userId, u1, u2, made } = twoCardUnitsFixture([2, 1]);

    recordReview(db, userId, at(at(made, u1.id), 0), Rating.Good, NOW);
    recordReview(db, userId, at(at(made, u1.id), 1), Rating.Good, NOW);
    assert.strictEqual(currentUnitId(db, userId), u2.id);

    assert.strictEqual(queueCounts(db, userId, NOW).newAvailable, 0);
    assert.strictEqual(nextQueueItem(db, userId, NOW), null);
  });
});

describe("nextDueTime", () => {
  it("is null when nothing has been introduced", () => {
    const { db, userId } = fixture();
    assert.strictEqual(nextDueTime(db, userId, NOW), null);
  });

  it("finds the earliest future due time across every unit", () => {
    const { db, userId, u1, u2, made } = fixture();

    recordReview(db, userId, at(at(made, u1.id), 0), Rating.Again, NOW);

    recordReview(db, userId, at(at(made, u2.id), 0), Rating.Easy, NOW);

    const next = nextDueTime(db, userId, NOW);
    assert.ok(next);
    assert.ok(next.getTime() > NOW.getTime());

    const row = first(
      db
        .select()
        .from(userCards)
        .where(and(eq(userCards.userId, userId), eq(userCards.cardId, at(at(made, u1.id), 0))))
        .all(),
    );
    assert.strictEqual(next.toISOString(), row.due);
  });

  it("ignores cards already due (nextQueueItem would serve those instead)", () => {
    const { db, userId, u1, made } = fixture();
    recordReview(db, userId, at(at(made, u1.id), 0), Rating.Again, NOW);
    const later = new Date("2026-03-11T09:00:00.000Z");
    assert.strictEqual(nextDueTime(db, userId, later), null);
  });
});

describe("recordReview", () => {
  it("creates a user_cards row on first review and updates it on the second", () => {
    const { db, userId, u1, made } = fixture();
    recordReview(db, userId, at(at(made, u1.id), 0), Rating.Good, NOW);
    const head = first(db.select().from(userCards).all());
    assert.strictEqual(head.reps, 1);

    const later = new Date("2026-03-12T09:00:00.000Z");
    recordReview(db, userId, at(at(made, u1.id), 0), Rating.Good, later);
    const rows = db.select().from(userCards).all();
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(at(rows, 0).reps, 2);
  });
});
