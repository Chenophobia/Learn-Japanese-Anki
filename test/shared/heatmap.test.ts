import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { at } from "../../src/server/db/rows.ts";
import {
  HEATMAP_WEEKS,
  HEATMAP_WINDOW_DAYS,
  heatmapCells,
  heatmapRange,
  MIN_LABEL_COLUMNS,
  monthByColumn,
  monthLabelColumns,
} from "../../src/shared/heatmap.ts";

function monthsForGrid(end: Date): number[] {
  return Array.from({ length: HEATMAP_WEEKS }, (_, w) => {
    const date = new Date(end);
    date.setUTCDate(date.getUTCDate() - ((HEATMAP_WEEKS - 1 - w) * 7 + 6));
    return date.getUTCMonth();
  });
}

function daysBetween(start: string, end: string): number {
  return (Date.parse(end) - Date.parse(start)) / 86_400_000;
}

describe("heatmapRange", () => {
  it("spans exactly the grid the component draws, whatever the weekday", () => {
    for (let day = 26; day <= 31; day++) {
      const { start, end } = heatmapRange(new Date(Date.UTC(2026, 6, day, 13, 30)));
      assert.strictEqual(daysBetween(start, end) + 1, HEATMAP_WEEKS * 7);
    }
  });

  it("ends on a Saturday so the last column is a complete week", () => {
    for (let day = 26; day <= 31; day++) {
      const { end } = heatmapRange(new Date(Date.UTC(2026, 6, day)));
      assert.strictEqual(new Date(`${end}T00:00:00Z`).getUTCDay(), 6);
    }
  });

  it("always contains today", () => {
    for (let day = 26; day <= 31; day++) {
      const now = new Date(Date.UTC(2026, 6, day, 23, 59));
      const { start, end } = heatmapRange(now);
      const today = now.toISOString().slice(0, 10);
      assert.strictEqual(start <= today && today <= end, true);
    }
  });

  it("starts no earlier than a window anchored on today, which is what made the query and grid disagree", () => {
    for (let day = 26; day <= 31; day++) {
      const now = new Date(Date.UTC(2026, 6, day));
      const { start } = heatmapRange(now);

      const oldAnchor = new Date(now);
      oldAnchor.setUTCDate(oldAnchor.getUTCDate() - (HEATMAP_WINDOW_DAYS - 1));
      const oldStart = oldAnchor.toISOString().slice(0, 10);

      assert.strictEqual(start >= oldStart, true);
    }
  });

  it("never labels two columns closer together than a label is wide", () => {
    for (const year of [2024, 2026]) {
      for (let day = 0; day < 366; day++) {
        const end = new Date(Date.UTC(year, 0, 1 + day));
        const labelled = monthLabelColumns(monthsForGrid(end));

        const columns = labelled.flatMap((show, i) => (show ? [i] : []));
        for (let i = 1; i < columns.length; i++) {
          assert.ok(at(columns, i) - at(columns, i - 1) >= MIN_LABEL_COLUMNS);
        }
      }
    }
  });

  it("leaves room after the last label so it cannot overflow the right edge", () => {
    for (let day = 0; day < 366; day++) {
      const end = new Date(Date.UTC(2026, 0, 1 + day));
      const labelled = monthLabelColumns(monthsForGrid(end));

      const last = labelled.lastIndexOf(true);
      assert.ok(HEATMAP_WEEKS - last >= MIN_LABEL_COLUMNS);
    }
  });

  it("still labels most of the year — the spacing rule must not swallow months", () => {
    for (let day = 0; day < 366; day += 29) {
      const end = new Date(Date.UTC(2026, 0, 1 + day));
      const shown = monthLabelColumns(monthsForGrid(end)).filter(Boolean).length;

      assert.ok(shown >= 11);
    }
  });

  it("drops the leading partial month that used to collide with the next one", () => {
    const months = [6, 7, 7, 7, 7, 8, 8, 8, 8, 9, 9, 9, 9];
    const labelled = monthLabelColumns(months);

    assert.strictEqual(at(labelled, 0), false);
    assert.strictEqual(at(labelled, 1), true);
  });

  it("is unaffected by the local timezone of the host", () => {
    const late = heatmapRange(new Date(Date.UTC(2026, 6, 29, 23, 30)));
    const early = heatmapRange(new Date(Date.UTC(2026, 6, 30, 0, 30)));
    assert.strictEqual(late.end, early.end);
    assert.strictEqual(late.start, early.start);
  });
});

describe("heatmapCells", () => {
  const NOW = new Date(Date.UTC(2026, 6, 29, 13, 30));

  it("produces one cell per day of the window, in 53 columns of 7 rows", () => {
    const cells = heatmapCells([], NOW);
    assert.strictEqual(cells.length, HEATMAP_WINDOW_DAYS);
    assert.strictEqual(Math.max(...cells.map((c) => c.column)), HEATMAP_WEEKS - 1);
    assert.ok(cells.every((c) => c.row >= 0 && c.row <= 6));
  });

  it("matches the window's start and end dates", () => {
    const { start, end } = heatmapRange(NOW);
    const cells = heatmapCells([], NOW);
    assert.strictEqual(at(cells, 0).date, start);
    assert.strictEqual(at(cells, cells.length - 1).date, end);
  });

  it("marks exactly one cell as today, on the last column", () => {
    const cells = heatmapCells([], NOW);
    const todayCells = cells.filter((c) => c.isToday);
    assert.strictEqual(todayCells.length, 1);
    assert.strictEqual(at(todayCells, 0).column, HEATMAP_WEEKS - 1);
  });

  it("gives zero-review days level 0 and shades the rest by quarters of the busiest day", () => {
    const { start } = heatmapRange(NOW);
    const reviewsByDay = [
      { date: start, count: 1 },
      { date: NOW.toISOString().slice(0, 10), count: 8 },
    ];
    const cells = heatmapCells(reviewsByDay, NOW);
    const byDate = new Map(cells.map((c) => [c.date, c]));
    assert.strictEqual(byDate.get(start)?.level, 1);
    assert.strictEqual(byDate.get(NOW.toISOString().slice(0, 10))?.level, 4);
    assert.ok(cells.some((c) => c.count === 0 && c.level === 0));
  });

  it("never shades an empty window", () => {
    const cells = heatmapCells([], NOW);
    assert.ok(cells.every((c) => c.level === 0));
  });
});

describe("monthByColumn", () => {
  it("has one month per column, matching the heatmap grid's own month-labelling basis", () => {
    const NOW = new Date(Date.UTC(2026, 6, 29));
    const months = monthByColumn(NOW);
    assert.strictEqual(months.length, HEATMAP_WEEKS);
    assert.deepStrictEqual(months, monthsForGrid(heatmapRange(NOW).endDate));
  });
});
