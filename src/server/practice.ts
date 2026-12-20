import { and, asc, eq, sql } from "drizzle-orm";
import type { PracticeChapter } from "../shared/api.ts";
import { unitKindSchema } from "../shared/cards.ts";
import type { Db } from "./db/connect.ts";
import { cards, chapters, reviewLogs, units, userCards } from "./db/schema.ts";
import { Rating } from "./scheduler.ts";

export function practiceTopics(db: Db, userId: number): PracticeChapter[] {
  const rows = db
    .select({
      chapterId: chapters.id,
      chapterTitle: chapters.title,
      unitId: units.id,
      unitTitle: units.title,
      unitKind: units.kind,
      learned: sql<number>`count(*)`,
    })
    .from(userCards)
    .innerJoin(cards, eq(cards.id, userCards.cardId))
    .innerJoin(units, eq(units.id, cards.unitId))
    .innerJoin(chapters, eq(chapters.id, units.chapterId))
    .where(eq(userCards.userId, userId))
    .groupBy(chapters.id, units.id)
    .orderBy(asc(chapters.order), asc(units.order))
    .all();

  const byChapter = new Map<number, PracticeChapter>();
  for (const row of rows) {
    let chapter = byChapter.get(row.chapterId);
    if (!chapter) {
      chapter = { id: row.chapterId, title: row.chapterTitle, topics: [] };
      byChapter.set(row.chapterId, chapter);
    }
    chapter.topics.push({
      id: row.unitId,
      title: row.unitTitle,
      kind: unitKindSchema.parse(row.unitKind),
      learned: row.learned,
    });
  }

  return [...byChapter.values()];
}

type PracticeCard = {
  cardId: number;
  topicId: number;
  unitKind: string;
  frontJson: string;
  backJson: string;
  missCount: number;
  lastMissedAt: string | null;
};

export function practiceCards(db: Db, userId: number): PracticeCard[] {
  return db
    .select({
      cardId: cards.id,
      topicId: units.id,
      unitKind: units.kind,
      frontJson: cards.frontJson,
      backJson: cards.backJson,
      missCount: sql<number>`count(${reviewLogs.id})`,
      lastMissedAt: sql<string | null>`max(${reviewLogs.reviewedAt})`,
    })
    .from(userCards)
    .innerJoin(cards, eq(cards.id, userCards.cardId))
    .innerJoin(units, eq(units.id, cards.unitId))
    .leftJoin(
      reviewLogs,
      and(
        eq(reviewLogs.userId, userCards.userId),
        eq(reviewLogs.cardId, userCards.cardId),
        eq(reviewLogs.rating, Rating.Again),
      ),
    )
    .where(eq(userCards.userId, userId))
    .groupBy(cards.id)
    .orderBy(cards.id)
    .all();
}
