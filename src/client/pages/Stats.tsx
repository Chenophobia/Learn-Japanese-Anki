import { useEffect, useRef } from "react";
import {
  type ChapterProgress,
  type Stats as StatsPayload,
  statsDataSchema,
  type UnitProgress,
} from "../../shared/api.ts";
import {
  HEATMAP_WEEKS,
  type HeatCell,
  heatmapCells,
  monthByColumn,
  monthLabelColumns,
} from "../../shared/heatmap.ts";
import { DisclosureChevron } from "../components/DisclosureChevron.tsx";
import { useAuthedJson } from "../shell/useAuthedJson.ts";

const WEEKDAY_ROWS = [
  { key: "sun", label: "" },
  { key: "mon", label: "Mon" },
  { key: "tue", label: "" },
  { key: "wed", label: "Wed" },
  { key: "thu", label: "" },
  { key: "fri", label: "Fri" },
  { key: "sat", label: "" },
];
const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const HEAT_BG = ["bg-heat-0", "bg-heat-1", "bg-heat-2", "bg-heat-3", "bg-heat-4"];

function Tile({ label, value, caption }: { label: string; value: string; caption?: string }) {
  return (
    <div
      data-testid="stat-tile"
      data-label={label}
      className="border-hairline bg-surface rounded-lg border p-4"
    >
      <p className="text-ink-muted text-xs font-semibold tracking-wide uppercase">{label}</p>
      <p className="text-ink mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {caption && <p className="text-ink-muted mt-1 text-xs">{caption}</p>}
    </div>
  );
}

function streakCaption(streak: number): string {
  if (streak === 0) return "Study today to start one";
  if (streak === 1) return "First day — keep it up";
  return "days running";
}

function TriBar({
  mature,
  young,
  notStarted,
}: {
  mature: number;
  young: number;
  notStarted: number;
}) {
  const total = mature + young + notStarted;
  const pct = (n: number) => (total === 0 ? 0 : (n / total) * 100);
  return (
    <div
      className="bg-hairline flex h-1.5 w-full overflow-hidden rounded-full"
      role="img"
      aria-label={`${mature} mature, ${young} young, ${notStarted} not started`}
    >
      <div className="bg-accent h-full" style={{ width: `${pct(mature)}%` }} />
      <div className="bg-accent/40 h-full" style={{ width: `${pct(young)}%` }} />
    </div>
  );
}

function StatsUnitRow({ unit }: { unit: UnitProgress }) {
  const young = unit.introduced - unit.mature;
  const notStarted = unit.total - unit.introduced;
  return (
    <li className="flex items-center gap-3 px-4 py-2.5 text-sm">
      <span className="min-w-0 flex-1 truncate">{unit.title}</span>
      <span className="w-24 shrink-0">
        <TriBar mature={unit.mature} young={young} notStarted={notStarted} />
      </span>
      <span className="text-ink-muted shrink-0 tabular-nums">
        {unit.introduced}/{unit.total}
      </span>
      <span className="text-ink-muted/70 hidden w-16 shrink-0 text-right tabular-nums sm:inline">
        {unit.mature} mature
      </span>
    </li>
  );
}

function ChapterRow({ chapter }: { chapter: ChapterProgress }) {
  const mature = chapter.units.reduce((acc, u) => acc + u.mature, 0);
  const young = chapter.introduced - mature;
  const notStarted = chapter.total - chapter.introduced;
  const startedUnits = chapter.units.filter((u) => u.introduced > 0);

  return (
    <details
      open={chapter.introduced > 0}
      data-testid="chapter-row"
      className="group bg-surface border-hairline overflow-hidden rounded-lg border"
    >
      <summary className="focus-visible:ring-accent flex cursor-pointer list-none items-center gap-3 p-4 select-none focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-ink truncate font-medium">{chapter.title}</h3>
            <span className="text-ink-muted shrink-0 text-sm tabular-nums">
              {chapter.introduced}
              <span className="opacity-60">/{chapter.total}</span>
            </span>
          </div>
          <div className="mt-2">
            <TriBar mature={mature} young={young} notStarted={notStarted} />
          </div>
          <p className="text-ink-muted mt-1 text-xs tabular-nums">{mature} mature</p>
        </div>
        <DisclosureChevron />
      </summary>

      {startedUnits.length > 0 ? (
        <ul className="border-hairline border-t">
          {startedUnits.map((unit) => (
            <StatsUnitRow key={unit.id} unit={unit} />
          ))}
        </ul>
      ) : (
        <p className="text-ink-muted border-hairline border-t px-4 py-3 text-sm">
          No cards started in this chapter yet.
        </p>
      )}
    </details>
  );
}

function monthLabel(cell: HeatCell, labelled: boolean[], months: number[]): string | null {
  const month = months[cell.column];
  if (cell.row !== 0 || !labelled[cell.column] || month === undefined) return null;
  return MONTH_NAMES[month] ?? null;
}

function Heatmap({ stats }: { stats: StatsPayload }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const now = new Date();
  const cells = heatmapCells(stats.reviewsByDay, now);
  const months = monthByColumn(now);
  const labelled = monthLabelColumns(months);
  const columns = Array.from({ length: HEATMAP_WEEKS }, (_, c) =>
    cells.filter((cell) => cell.column === c),
  ).flatMap((week) => {
    const [head] = week;
    return head ? [{ head, week }] : [];
  });
  const totalReviews = stats.reviewsByDay.reduce((acc, d) => acc + d.count, 0);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);

  return (
    <div>
      <div ref={scrollRef} data-testid="heatmap-scroll" className="overflow-x-auto">
        <div className="inline-flex gap-2 py-1 pr-4 pl-10">
          <div className="text-ink-muted/70 -ml-10 flex w-8 shrink-0 flex-col gap-[3px] text-[10px] leading-none">
            <span className="h-[11px]" />
            {WEEKDAY_ROWS.map((weekday) => (
              <span
                key={weekday.key}
                data-testid="heatmap-weekday"
                className="flex h-[11px] items-center"
              >
                {weekday.label}
              </span>
            ))}
          </div>
          {columns.map(({ head, week }) => (
            <div
              key={head.date}
              data-testid="heatmap-column"
              className="flex shrink-0 flex-col gap-[3px]"
            >
              <span
                data-testid="heatmap-month"
                className="text-ink-muted/70 block h-[11px] text-[10px] leading-none whitespace-nowrap"
              >
                {monthLabel(head, labelled, months)}
              </span>
              {week.map((cell) => (
                <span
                  key={cell.date}
                  data-testid="heatmap-cell"
                  data-date={cell.date}
                  data-level={cell.level}
                  data-today={cell.isToday}
                  title={`${cell.date}: ${cell.count} review${cell.count === 1 ? "" : "s"}`}
                  className={`block h-[11px] w-[11px] rounded-[2px] ${HEAT_BG[cell.level]} ${
                    cell.isToday ? "ring-accent ring-1" : ""
                  }`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="text-ink-muted mt-2 flex items-center justify-end gap-1.5 pr-4 text-[11px]">
        <span>Less</span>
        {HEAT_BG.map((cls) => (
          <span
            key={cls}
            data-testid="heatmap-legend-swatch"
            className={`h-[11px] w-[11px] rounded-[2px] ${cls}`}
          />
        ))}
        <span>More</span>
      </div>
      <p data-testid="heatmap-summary" className="sr-only">
        {totalReviews} review{totalReviews === 1 ? "" : "s"} in the last year.{" "}
        {stats.reviewsByDay.map((day) => (
          <span key={day.date}>
            {day.date}: {day.count} review{day.count === 1 ? "" : "s"}.{" "}
          </span>
        ))}
      </p>
    </div>
  );
}

export function Stats() {
  const data = useAuthedJson("/api/stats", statsDataSchema);

  if (!data) return <p className="text-ink-muted text-sm">Loading…</p>;

  const { stats, chapters } = data;
  const retentionLabel = stats.retention === null ? "—" : `${Math.round(stats.retention * 100)}%`;

  return (
    <>
      <div className="mb-6">
        <h1 className="text-ink text-2xl font-semibold">Your progress</h1>
        <p className="text-ink-muted mt-1 text-sm">
          {stats.learned === 0
            ? "Rate your first card to start tracking your progress."
            : `${stats.learned} card${stats.learned === 1 ? "" : "s"} learned so far`}
        </p>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <Tile
          label="Day streak"
          value={String(stats.streak)}
          caption={
            stats.streak > 1
              ? `${stats.streak} ${streakCaption(stats.streak)}`
              : streakCaption(stats.streak)
          }
        />
        <Tile
          label="Retention"
          value={retentionLabel}
          caption={
            stats.retention === null
              ? "Not enough graduated reviews yet"
              : "of graded reviews recalled"
          }
        />
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Tile label="Learned" value={String(stats.learned)} />
        <Tile label="Mature" value={String(stats.mature)} />
        <Tile label="Young" value={String(stats.young)} />
        <Tile label="Due today" value={String(stats.dueToday)} />
        <Tile label="Due tomorrow" value={String(stats.dueTomorrow)} />
      </div>

      <div className="border-hairline bg-surface mb-6 rounded-lg border p-4">
        <Heatmap stats={stats} />
      </div>

      <h2 className="text-ink mb-3 text-lg font-semibold">By chapter</h2>
      <div className="space-y-3">
        {chapters.map((chapter) => (
          <ChapterRow key={chapter.id} chapter={chapter} />
        ))}
      </div>
    </>
  );
}
