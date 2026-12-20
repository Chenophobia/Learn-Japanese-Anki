import type { AccuracyDay } from "./api.ts";

type AccuracyTrend = "up" | "down" | "flat";

type StudyDayComparison =
  | { kind: "insufficient" }
  | { kind: "compared"; windowDays: number; recentAvg: number; priorAvg: number };

export function average(days: ReadonlyArray<AccuracyDay>): number {
  if (days.length === 0) return 0;
  return days.reduce((acc, day) => acc + day.accuracy, 0) / days.length;
}

export function latestDay(days: ReadonlyArray<AccuracyDay>): AccuracyDay | null {
  return days.length === 0 ? null : (days[days.length - 1] ?? null);
}

export function accuracyTrend(days: ReadonlyArray<AccuracyDay>): AccuracyTrend {
  const half = Math.floor(days.length / 2);
  if (half < 1) return "flat";
  const earlierAvg = average(days.slice(0, half));
  const laterAvg = average(days.slice(days.length - half));
  if (laterAvg > earlierAvg) return "up";
  if (laterAvg < earlierAvg) return "down";
  return "flat";
}

export function studyDayComparison(days: ReadonlyArray<AccuracyDay>): StudyDayComparison {
  const windowDays = Math.min(7, Math.floor(days.length / 2));
  if (windowDays < 1) return { kind: "insufficient" };
  const recent = days.slice(days.length - windowDays);
  const prior = days.slice(days.length - windowDays * 2, days.length - windowDays);
  return {
    kind: "compared",
    windowDays,
    recentAvg: average(recent),
    priorAvg: average(prior),
  };
}
