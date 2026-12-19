export const HEATMAP_WEEKS = 53;
export const HEATMAP_WINDOW_DAYS = HEATMAP_WEEKS * 7;

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export const MIN_LABEL_COLUMNS = 3;

export function monthLabelColumns(monthByColumn: number[]): boolean[] {
  const starts = monthByColumn.reduce<number[]>((acc, month, i) => {
    if (i === 0 || monthByColumn[i - 1] !== month) acc.push(i);
    return acc;
  }, []);

  const labelled: boolean[] = Array(monthByColumn.length).fill(false);
  starts.forEach((column, i) => {
    const next = starts[i + 1] ?? monthByColumn.length;
    if (next - column >= MIN_LABEL_COLUMNS) labelled[column] = true;
  });
  return labelled;
}

export function heatmapRange(now: Date): { start: string; end: string; endDate: Date } {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  end.setUTCDate(end.getUTCDate() + (6 - end.getUTCDay()));

  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (HEATMAP_WINDOW_DAYS - 1));

  return { start: isoDay(start), end: isoDay(end), endDate: end };
}

export type HeatLevel = 0 | 1 | 2 | 3 | 4;

export type HeatCell = {
  date: string;
  count: number;
  level: HeatLevel;
  column: number;
  row: number;
  isToday: boolean;
};

function heatLevel(count: number, max: number): HeatLevel {
  if (count === 0 || max === 0) return 0;
  const share = count / max;
  if (share > 0.75) return 4;
  if (share > 0.5) return 3;
  if (share > 0.25) return 2;
  return 1;
}

export function heatmapCells(
  reviewsByDay: ReadonlyArray<{ date: string; count: number }>,
  now: Date,
): HeatCell[] {
  const { start } = heatmapRange(now);
  const startDate = new Date(`${start}T00:00:00.000Z`);
  const today = isoDay(now);
  const counts = new Map(reviewsByDay.map((d) => [d.date, d.count]));
  const max = reviewsByDay.reduce((acc, d) => Math.max(acc, d.count), 0);

  return Array.from({ length: HEATMAP_WINDOW_DAYS }, (_, i) => {
    const date = new Date(startDate);
    date.setUTCDate(date.getUTCDate() + i);
    const dateStr = isoDay(date);
    const count = counts.get(dateStr) ?? 0;
    return {
      date: dateStr,
      count,
      level: heatLevel(count, max),
      column: Math.floor(i / 7),
      row: i % 7,
      isToday: dateStr === today,
    };
  });
}

export function monthByColumn(now: Date): number[] {
  const { start } = heatmapRange(now);
  const startDate = new Date(`${start}T00:00:00.000Z`);
  return Array.from({ length: HEATMAP_WEEKS }, (_, column) => {
    const date = new Date(startDate);
    date.setUTCDate(date.getUTCDate() + column * 7);
    return date.getUTCMonth();
  });
}
