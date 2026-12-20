import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  accuracyTrend,
  average,
  latestDay,
  studyDayComparison,
} from "../../src/shared/accuracy.ts";
import type { AccuracyDay } from "../../src/shared/api.ts";

function day(date: string, accuracy: number, reviews = 10): AccuracyDay {
  return { date, accuracy, reviews };
}

describe("average", () => {
  it("is 0 for no days", () => {
    assert.strictEqual(average([]), 0);
  });

  it("is the mean of each day's accuracy", () => {
    assert.strictEqual(average([day("2026-01-01", 0.5), day("2026-01-02", 1)]), 0.75);
  });
});

describe("latestDay", () => {
  it("is null for no days", () => {
    assert.strictEqual(latestDay([]), null);
  });

  it("is the last day in the array", () => {
    const days = [day("2026-01-01", 0.5), day("2026-01-02", 0.8)];
    assert.strictEqual(latestDay(days), days[1]);
  });
});

describe("accuracyTrend", () => {
  it("is flat with fewer than two days", () => {
    assert.strictEqual(accuracyTrend([]), "flat");
    assert.strictEqual(accuracyTrend([day("2026-01-01", 0.5)]), "flat");
  });

  it("is up when the later half averages higher than the earlier half", () => {
    const days = [day("2026-01-01", 0.5), day("2026-01-02", 0.5), day("2026-01-03", 0.9)];
    assert.strictEqual(accuracyTrend(days), "up");
  });

  it("is down when the later half averages lower than the earlier half", () => {
    const days = [day("2026-01-01", 0.9), day("2026-01-02", 0.5), day("2026-01-03", 0.5)];
    assert.strictEqual(accuracyTrend(days), "down");
  });

  it("is flat when both halves average the same", () => {
    const days = [day("2026-01-01", 0.5), day("2026-01-02", 1), day("2026-01-03", 0.5)];
    assert.strictEqual(accuracyTrend(days), "flat");
  });
});

describe("studyDayComparison", () => {
  it("is insufficient with fewer than two study days", () => {
    assert.deepStrictEqual(studyDayComparison([]), { kind: "insufficient" });
    assert.deepStrictEqual(studyDayComparison([day("2026-01-01", 0.5)]), { kind: "insufficient" });
  });

  it("compares the last 7 study days with the 7 before when there are at least 14", () => {
    const days = Array.from({ length: 14 }, (_, i) =>
      day(`2026-01-${String(i + 1).padStart(2, "0")}`, i < 7 ? 0.7 : 0.9),
    );
    const comparison = studyDayComparison(days);
    assert.strictEqual(comparison.kind, "compared");
    assert.strictEqual(comparison.kind === "compared" && comparison.windowDays, 7);
    assert.ok(comparison.kind === "compared" && Math.abs(comparison.recentAvg - 0.9) < 1e-9);
    assert.ok(comparison.kind === "compared" && Math.abs(comparison.priorAvg - 0.7) < 1e-9);
  });

  it("shrinks the window to half the study days when there are fewer than 14", () => {
    const days = Array.from({ length: 6 }, (_, i) => day(`2026-01-0${i + 1}`, i < 3 ? 0.4 : 0.8));
    const comparison = studyDayComparison(days);
    assert.strictEqual(comparison.kind, "compared");
    assert.strictEqual(comparison.kind === "compared" && comparison.windowDays, 3);
    assert.ok(comparison.kind === "compared" && Math.abs(comparison.recentAvg - 0.8) < 1e-9);
    assert.ok(comparison.kind === "compared" && Math.abs(comparison.priorAvg - 0.4) < 1e-9);
  });

  it("uses only an even number of days, dropping any odd day out", () => {
    const days = [day("2026-01-01", 0), day("2026-01-02", 1), day("2026-01-03", 1)];
    const comparison = studyDayComparison(days);
    assert.deepStrictEqual(comparison, {
      kind: "compared",
      windowDays: 1,
      recentAvg: 1,
      priorAvg: 1,
    });
  });
});
