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
import { practiceCards, practiceCounts } from "../../src/server/practice.ts";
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

function makeUnit(db: ReturnType<typeof createTestDb>, kind: string, chapterId: number) {
  return first(
    db
      .insert(units)
      .values({ chapterId, order: 1, title: `${kind} unit`, kind, dailyCap: 99 })
      .returning()
      .all(),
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
  const chapter = first(
    db.insert(chapters).values({ order: 1, title: "Ch", kind: "kana" }).returning().all(),
  );
  const kanaUnit = makeUnit(db, "kana", chapter.id);
  const kanjiUnit = makeUnit(db, "kanji", chapter.id);

  const alice = makeUser(db, "alice");
  const bob = makeUser(db, "bob");

  const kanaCard1 = makeCard(db, kanaUnit.id, 1);
  const kanaCard2 = makeCard(db, kanaUnit.id, 2);
  const kanjiCard1 = makeCard(db, kanjiUnit.id, 1);
  const unmetCard = makeCard(db, kanaUnit.id, 3);

  learn(db, alice.id, kanaCard1.id);
  learn(db, alice.id, kanaCard2.id);
  learn(db, alice.id, kanjiCard1.id);
  learn(db, bob.id, unmetCard.id);

  return { db, alice, bob, kanaCard1, kanaCard2, kanjiCard1, unmetCard };
}

describe("practiceCards", () => {
  it("returns only the user's learned cards, never an unmet or another user's card", () => {
    const { db, alice, kanaCard1, kanaCard2, kanjiCard1 } = fixture();
    const rows = practiceCards(db, alice.id, "all");
    assert.deepEqual(
      rows.map((r) => r.cardId).sort((a, b) => a - b),
      [kanaCard1.id, kanaCard2.id, kanjiCard1.id].sort((a, b) => a - b),
    );
  });

  it("filters by unit kind", () => {
    const { db, alice, kanjiCard1 } = fixture();
    const rows = practiceCards(db, alice.id, "kanji");
    assert.deepEqual(
      rows.map((r) => r.cardId),
      [kanjiCard1.id],
    );
  });

  it("returns nothing for a user who has learned nothing", () => {
    const { db } = fixture();
    const stranger = makeUser(db, "carol");
    assert.deepEqual(practiceCards(db, stranger.id, "all"), []);
  });

  it("never writes to user_cards or review_logs", () => {
    const { db, alice } = fixture();
    const before = {
      userCards: db.select().from(userCards).all().length,
      reviewLogs: db.select().from(reviewLogs).all().length,
    };
    for (let i = 0; i < 5; i++) {
      practiceCards(db, alice.id, "all");
      practiceCards(db, alice.id, "kana");
      practiceCounts(db, alice.id);
    }
    const after = {
      userCards: db.select().from(userCards).all().length,
      reviewLogs: db.select().from(reviewLogs).all().length,
    };
    assert.deepEqual(after, before);
  });
});

describe("practiceCounts", () => {
  it("counts learned cards per kind for only that user", () => {
    const { db, alice, bob } = fixture();
    assert.deepEqual(practiceCounts(db, alice.id), { kana: 2, kanji: 1, vocab: 0, grammar: 0 });
    assert.deepEqual(practiceCounts(db, bob.id), { kana: 1, kanji: 0, vocab: 0, grammar: 0 });
  });
});
