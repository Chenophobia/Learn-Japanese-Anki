import { and, asc, eq, sql } from "drizzle-orm";
import type { ChapterProgress, UnitProgress } from "../shared/api.ts";
import { unitKindSchema } from "../shared/cards.ts";
import type { Db } from "./db/connect.ts";
import { cards, chapters, units, userCards } from "./db/schema.ts";
import { currentUnitId } from "./queue.ts";

export const MATURE_STABILITY_DAYS = 21;
export const REVIEW_STATE = 2;

function statusAt(index: number, currentIndex: number): UnitProgress["status"] {
  if (index < currentIndex) return "done";
  if (index === currentIndex) return "current";
  return "locked";
}

export function chapterProgress(db: Db, userId: number): ChapterProgress[] {
  const rows = db
    .select({
      chapterId: chapters.id,
      chapterTitle: chapters.title,
      chapterKind: chapters.kind,
      unitId: units.id,
      unitTitle: units.title,
      unitKind: units.kind,
      total: sql<number>`count(${cards.id})`,
      introduced: sql<number>`count(${userCards.cardId})`,
      mature: sql<number>`sum(case when ${userCards.state} = ${REVIEW_STATE}
        and ${userCards.stability} >= ${MATURE_STABILITY_DAYS} then 1 else 0 end)`,
    })
    .from(chapters)
    .innerJoin(units, eq(units.chapterId, chapters.id))
    .innerJoin(cards, eq(cards.unitId, units.id))
    .leftJoin(userCards, and(eq(userCards.cardId, cards.id), eq(userCards.userId, userId)))
    .groupBy(chapters.id, units.id)
    .orderBy(asc(chapters.order), asc(units.order))
    .all();

  const current = currentUnitId(db, userId);
  const currentIndex = current === null ? rows.length : rows.findIndex((r) => r.unitId === current);

  const byChapter = new Map<number, ChapterProgress>();
  rows.forEach((row, index) => {
    let chapter = byChapter.get(row.chapterId);
    if (!chapter) {
      chapter = {
        id: row.chapterId,
        title: row.chapterTitle,
        kind: unitKindSchema.parse(row.chapterKind),
        total: 0,
        introduced: 0,
        units: [],
      };
      byChapter.set(row.chapterId, chapter);
    }
    chapter.total += row.total;
    chapter.introduced += row.introduced;
    chapter.units.push({
      id: row.unitId,
      title: row.unitTitle,
      kind: unitKindSchema.parse(row.unitKind),
      total: row.total,
      introduced: row.introduced,
      mature: row.mature ?? 0,
      status: statusAt(index, currentIndex),
    });
  });

  return [...byChapter.values()];
}
