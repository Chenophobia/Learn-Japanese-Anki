import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { first } from "../../src/server/db/rows.ts";
import {
  cards,
  chapters,
  reviewLogs,
  units,
  userCards,
  users,
} from "../../src/server/db/schema.ts";
import { practiceCards, practiceTopics } from "../../src/server/practice.ts";
import { Rating } from "../../src/server/scheduler.ts";
import { createTestDb } from "../support/test-db.ts";

const NOW = new Date("2026-03-10T09:00:00.000Z");

function makeUser(db: ReturnType<typeof createTestDb>, username: string) {
  return first(
    db
      .insert(users)
      .values({ username, passwordHash: "x", createdAt: NOW.toISOString() })
      .returning()
      .all(),
  );
}

function makeChapter(db: ReturnType<typeof createTestDb>, order: number, title: string) {
  return first(db.insert(chapters).values({ order, title, kind: "kana" }).returning().all());
}

function makeUnit(
  db: ReturnType<typeof createTestDb>,
  chapterId: number,
  order: number,
  title: string,
  kind: string,
) {
  return first(
    db.insert(units).values({ chapterId, order, title, kind, dailyCap: 99 }).returning().all(),
  );
}

function makeCard(db: ReturnType<typeof createTestDb>, unitId: number, order: number) {
  return first(
    db
      .insert(cards)
      .values({
        unitId,
        order,
        frontJson: JSON.stringify({ char: `f${order}` }),
        backJson: JSON.stringify({ romaji: `b${order}`, mnemonic: "m" }),
      })
      .returning()
      .all(),
  );
}

function review(
  db: ReturnType<typeof createTestDb>,
  userId: number,
  cardId: number,
  rating: number,
  reviewedAt: string,
) {
  db.insert(reviewLogs)
    .values({
      userId,
      cardId,
      rating,
      reviewedAt,
      state: 2,
      stability: 3,
      difficulty: 5,
      scheduledDays: 1,
    })
    .run();
}

function learn(db: ReturnType<typeof createTestDb>, userId: number, cardId: number) {
  db.insert(userCards)
    .values({
      userId,
      cardId,
      state: 2,
      stability: 3,
      difficulty: 5,
      due: NOW.toISOString(),
      scheduledDays: 1,
      learningSteps: 0,
      reps: 1,
      lapses: 0,
      lastReview: NOW.toISOString(),
    })
    .run();
}

function fixture() {
  const db = createTestDb();
  const ch1 = makeChapter(db, 1, "Chapter one");
  const ch2 = makeChapter(db, 2, "Chapter two");

  const topicA = makeUnit(db, ch1.id, 1, "Topic A", "kana");
  const topicB = makeUnit(db, ch1.id, 2, "Topic B", "kanji");
  const untouchedUnit = makeUnit(db, ch1.id, 3, "Topic untouched", "kana");
  const topicC = makeUnit(db, ch2.id, 1, "Topic C", "vocab");

  const alice = makeUser(db, "alice");
  const bob = makeUser(db, "bob");

  const aCard1 = makeCard(db, topicA.id, 1);
  const aCard2 = makeCard(db, topicA.id, 2);
  const bCard1 = makeCard(db, topicB.id, 1);
  const cCard1 = makeCard(db, topicC.id, 1);
  const untouchedCard = makeCard(db, untouchedUnit.id, 1);

  learn(db, alice.id, aCard1.id);
  learn(db, alice.id, aCard2.id);
  learn(db, alice.id, bCard1.id);
  learn(db, alice.id, cCard1.id);
  learn(db, bob.id, aCard1.id);

  return {
    db,
    alice,
    bob,
    ch1,
    ch2,
    topicA,
    topicB,
    topicC,
    untouchedUnit,
    aCard1,
    aCard2,
    bCard1,
    cCard1,
    untouchedCard,
  };
}

describe("practiceTopics", () => {
  it("groups learned topics by chapter in course order with per-topic counts", () => {
    const f = fixture();
    const result = practiceTopics(f.db, f.alice.id);

    assert.deepEqual(
      result.map((c) => c.title),
      ["Chapter one", "Chapter two"],
    );
    assert.deepEqual(result[0]?.topics, [
      { id: f.topicA.id, title: "Topic A", kind: "kana", learned: 2 },
      { id: f.topicB.id, title: "Topic B", kind: "kanji", learned: 1 },
    ]);
    assert.deepEqual(result[1]?.topics, [
      { id: f.topicC.id, title: "Topic C", kind: "vocab", learned: 1 },
    ]);
  });

  it("never lists a topic or chapter the user has not touched", () => {
    const f = fixture();
    const topicIds = practiceTopics(f.db, f.alice.id).flatMap((c) => c.topics.map((t) => t.id));
    assert.ok(!topicIds.includes(f.untouchedUnit.id));
  });

  it("shows only what the other user learned", () => {
    const f = fixture();
    const result = practiceTopics(f.db, f.bob.id);
    assert.deepEqual(
      result.map((c) => c.title),
      ["Chapter one"],
    );
    assert.deepEqual(result[0]?.topics, [
      { id: f.topicA.id, title: "Topic A", kind: "kana", learned: 1 },
    ]);
  });
});

describe("practiceCards", () => {
  it("returns learned cards with their topic id, never an unlearned or another user's card", () => {
    const f = fixture();
    const rows = practiceCards(f.db, f.alice.id);
    assert.deepEqual(
      rows.map((r) => ({ cardId: r.cardId, topicId: r.topicId })),
      [
        { cardId: f.aCard1.id, topicId: f.topicA.id },
        { cardId: f.aCard2.id, topicId: f.topicA.id },
        { cardId: f.bCard1.id, topicId: f.topicB.id },
        { cardId: f.cCard1.id, topicId: f.topicC.id },
      ],
    );
  });

  it("returns only the other user's own cards", () => {
    const f = fixture();
    const rows = practiceCards(f.db, f.bob.id);
    assert.deepEqual(
      rows.map((r) => r.cardId),
      [f.aCard1.id],
    );
  });
});

describe("practiceCards miss stats", () => {
  it("counts only this user's Again-rated reviews per card, with the latest miss date", () => {
    const f = fixture();
    review(f.db, f.alice.id, f.aCard1.id, Rating.Again, "2026-03-01T00:00:00.000Z");
    review(f.db, f.alice.id, f.aCard1.id, Rating.Again, "2026-03-05T00:00:00.000Z");
    review(f.db, f.alice.id, f.aCard1.id, Rating.Good, "2026-03-06T00:00:00.000Z");
    review(f.db, f.alice.id, f.bCard1.id, Rating.Hard, "2026-03-02T00:00:00.000Z");
    review(f.db, f.bob.id, f.aCard1.id, Rating.Again, "2026-03-09T00:00:00.000Z");

    const rows = practiceCards(f.db, f.alice.id);
    const byId = new Map(
      rows.map((r) => [r.cardId, { missCount: r.missCount, lastMissedAt: r.lastMissedAt }]),
    );

    assert.deepEqual(byId.get(f.aCard1.id), {
      missCount: 2,
      lastMissedAt: "2026-03-05T00:00:00.000Z",
    });
    assert.deepEqual(byId.get(f.bCard1.id), { missCount: 0, lastMissedAt: null });
  });
});

describe("practice reads never write", () => {
  it("leaves user_cards and review_logs untouched", () => {
    const f = fixture();
    const before = {
      userCards: f.db.select().from(userCards).all().length,
      reviewLogs: f.db.select().from(reviewLogs).all().length,
    };
    for (let i = 0; i < 5; i++) {
      practiceTopics(f.db, f.alice.id);
      practiceCards(f.db, f.alice.id);
    }
    const after = {
      userCards: f.db.select().from(userCards).all().length,
      reviewLogs: f.db.select().from(reviewLogs).all().length,
    };
    assert.deepEqual(after, before);
  });
});
