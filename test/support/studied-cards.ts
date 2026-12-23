import type { Db } from "../../src/server/db/connect.ts";
import { first } from "../../src/server/db/rows.ts";
import { cards, chapters, units, userCards, users } from "../../src/server/db/schema.ts";

const FACES = {
  vocab: (text: string) => ({
    front: { word: text },
    back: { reading: text, meaning: "m", example_sentence: text },
  }),
  grammar: (text: string) => ({ front: { pattern: text }, back: { meaning: "m", example: text } }),
  kana: (text: string) => ({ front: { char: text }, back: { romaji: "r", mnemonic: "m" } }),
};

let nextOrder = 0;

export function addUser(db: Db, username: string): number {
  const values = { username, passwordHash: "x", createdAt: "2026-01-01" };
  return first(db.insert(users).values(values).returning().all()).id;
}

export function studyCard(
  db: Db,
  userId: number,
  kind: keyof typeof FACES,
  text: string,
  lastReview: string,
): void {
  nextOrder += 1;
  const order = nextOrder;
  const chapter = first(db.insert(chapters).values({ order, title: "c", kind }).returning().all());
  const unit = first(
    db
      .insert(units)
      .values({ chapterId: chapter.id, order, title: "u", kind, dailyCap: 99 })
      .returning()
      .all(),
  );
  const { front, back } = FACES[kind](text);
  const card = first(
    db
      .insert(cards)
      .values({
        unitId: unit.id,
        order,
        frontJson: JSON.stringify(front),
        backJson: JSON.stringify(back),
      })
      .returning()
      .all(),
  );
  db.insert(userCards)
    .values({
      userId,
      cardId: card.id,
      state: 2,
      stability: 3,
      difficulty: 5,
      due: lastReview,
      scheduledDays: 1,
      learningSteps: 0,
      reps: 1,
      lapses: 0,
      lastReview,
    })
    .run();
}
