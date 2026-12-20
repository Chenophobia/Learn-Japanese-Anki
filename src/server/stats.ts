import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import type { Stats } from "../shared/api.ts";
import { heatmapRange } from "../shared/heatmap.ts";
import type { Db } from "./db/connect.ts";
import { reviewLogs, userCards } from "./db/schema.ts";
import { MATURE_STABILITY_DAYS, REVIEW_STATE } from "./progress.ts";
import { utcDayStart } from "./utc-day.ts";

const ACCURACY_DAYS = 30;

function isoDay(date: Date): string {
  return utcDayStart(date).toISOString().slice(0, 10);
}

export function userStats(db: Db, userId: number, now: Date = new Date()): Stats {
  const [totals] = db
    .select({
      learned: sql<number>`count(*)`,
      mature: sql<number>`sum(case when ${userCards.state} = ${REVIEW_STATE}
        and ${userCards.stability} >= ${MATURE_STABILITY_DAYS} then 1 else 0 end)`,
    })
    .from(userCards)
    .where(eq(userCards.userId, userId))
    .all();

  const learned = totals?.learned ?? 0;
  const mature = totals?.mature ?? 0;

  const [recall] = db
    .select({
      reviewed: sql<number>`count(*)`,
      recalled: sql<number>`sum(case when ${reviewLogs.rating} >= 2 then 1 else 0 end)`,
    })
    .from(reviewLogs)
    .where(and(eq(reviewLogs.userId, userId), eq(reviewLogs.state, REVIEW_STATE)))
    .all();

  const todayEnd = utcDayStart(now, 1).toISOString();
  const tomorrowEnd = utcDayStart(now, 2).toISOString();

  const [due] = db
    .select({
      dueToday: sql<number>`sum(case when ${userCards.due} < ${todayEnd} then 1 else 0 end)`,
      dueTomorrow: sql<number>`sum(case when ${userCards.due} >= ${todayEnd}
        and ${userCards.due} < ${tomorrowEnd} then 1 else 0 end)`,
    })
    .from(userCards)
    .where(eq(userCards.userId, userId))
    .all();

  const window = heatmapRange(now);

  const dayCol = sql<string>`substr(${reviewLogs.reviewedAt}, 1, 10)`;
  const byDay = db
    .select({ date: dayCol, count: sql<number>`count(*)` })
    .from(reviewLogs)
    .where(
      and(
        eq(reviewLogs.userId, userId),

        gte(reviewLogs.reviewedAt, `${window.start}T00:00:00.000Z`),
      ),
    )
    .groupBy(dayCol)
    .orderBy(asc(dayCol))
    .all();

  const allDays = allActivityDays(db, userId, dayCol);
  const streak = computeStreak(allDays, now);
  const bestStreak = longestRun(allDays);

  const accuracyRows = db
    .select({
      date: dayCol,
      reviews: sql<number>`count(*)`,
      correct: sql<number>`sum(case when ${reviewLogs.rating} >= 2 then 1 else 0 end)`,
    })
    .from(reviewLogs)
    .where(eq(reviewLogs.userId, userId))
    .groupBy(dayCol)
    .orderBy(desc(dayCol))
    .limit(ACCURACY_DAYS)
    .all();

  const accuracyByDay = accuracyRows
    .map((row) => ({ date: row.date, accuracy: row.correct / row.reviews, reviews: row.reviews }))
    .reverse();

  return {
    learned,
    mature,
    young: learned - mature,
    streak,
    bestStreak,
    retention: recall && recall.reviewed > 0 ? recall.recalled / recall.reviewed : null,
    dueToday: due?.dueToday ?? 0,
    dueTomorrow: due?.dueTomorrow ?? 0,
    reviewsByDay: byDay,
    accuracyByDay,
  };
}

function allActivityDays(
  db: Db,
  userId: number,
  dayCol: ReturnType<typeof sql<string>>,
): Set<string> {
  const rows = db
    .select({ date: dayCol })
    .from(reviewLogs)
    .where(eq(reviewLogs.userId, userId))
    .groupBy(dayCol)
    .all();
  return new Set(rows.map((r) => r.date));
}

function computeStreak(days: Set<string>, now: Date): number {
  let cursor = days.has(isoDay(now)) ? utcDayStart(now) : utcDayStart(now, -1);
  let streak = 0;
  while (days.has(isoDay(cursor))) {
    streak++;
    cursor = utcDayStart(cursor, -1);
  }
  return streak;
}

function longestRun(days: Set<string>): number {
  const dayIndices = [...days]
    .map((day) => Date.parse(`${day}T00:00:00.000Z`) / 86_400_000)
    .sort((a, b) => a - b);

  let best = 0;
  let current = 0;
  let previous: number | null = null;
  for (const day of dayIndices) {
    current = previous !== null && day === previous + 1 ? current + 1 : 1;
    best = Math.max(best, current);
    previous = day;
  }
  return best;
}
