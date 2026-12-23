import { Fragment } from "react";
import { type ChapterProgress, mapDataSchema, type UnitProgress } from "../../shared/api.ts";
import { DisclosureChevron } from "../components/DisclosureChevron.tsx";
import { PageStatus } from "../components/PageStatus.tsx";
import { ProgressBar } from "../components/ProgressBar.tsx";
import { RollingNumber } from "../components/RollingNumber.tsx";
import { navigateOnClick } from "../shell/router.ts";
import { useAuthedJson } from "../shell/useAuthedJson.ts";
import { useRevalidate } from "../shell/useRevalidate.ts";

const TRACK_LABELS: Record<ChapterProgress["kind"], string> = {
  kana: "Alphabet",
  kanji: "Kanji",
  vocab: "Vocabulary",
  grammar: "Grammar",
};

function connectorClass(active: boolean): string {
  return active ? "bg-accent" : "bg-hairline";
}

function UnitRow({
  unit,
  previousStatus,
  isLast,
}: {
  unit: UnitProgress;
  previousStatus: UnitProgress["status"] | undefined;
  isLast: boolean;
}) {
  return (
    <li
      aria-current={unit.status === "current" ? "step" : undefined}
      className={`flex items-center gap-3 px-4 py-2.5 text-sm ${
        unit.status === "locked" ? "text-ink-muted/70" : ""
      } ${unit.status === "done" ? "text-ink-muted" : ""} ${
        unit.status === "current" ? "bg-accent/5" : ""
      }`}
    >
      <span className="relative flex w-5 shrink-0 items-center justify-center self-stretch">
        {previousStatus !== undefined && (
          <span
            className={`path-line absolute top-0 left-1/2 h-1/2 w-px -translate-x-1/2 ${connectorClass(
              previousStatus === "done",
            )}`}
          />
        )}
        {!isLast && (
          <span
            className={`path-line absolute bottom-0 left-1/2 h-1/2 w-px -translate-x-1/2 ${connectorClass(
              unit.status === "done",
            )}`}
          />
        )}
        {unit.status === "done" && (
          <span className="bg-ink-muted/60 relative z-10 h-2.5 w-2.5 rounded-full" />
        )}
        {unit.status === "current" && (
          <span className="path-dot-current bg-accent relative z-10 h-3 w-3 rounded-full" />
        )}
        {unit.status === "locked" && (
          <span className="border-hairline bg-surface relative z-10 h-2 w-2 rounded-full border" />
        )}
      </span>

      <span className="text-ink-muted/70 hidden w-14 shrink-0 text-[11px] tracking-wide uppercase md:inline">
        {unit.kind}
      </span>

      <span
        className={`min-w-0 flex-1 truncate ${unit.status === "current" ? "text-ink font-semibold" : ""}`}
      >
        {unit.title}
      </span>

      {unit.status === "current" && (
        <span className="bg-accent/10 text-accent shrink-0 rounded-full px-2 py-0.5 text-xs font-medium">
          Current
        </span>
      )}
      {unit.status === "locked" && <span className="sr-only">Locked</span>}
      {unit.status === "done" && <span className="sr-only">Done</span>}

      <span className="text-ink-muted shrink-0 tabular-nums">
        {unit.introduced}/{unit.total}
      </span>
      <span className="text-ink-muted/70 hidden w-16 shrink-0 text-right tabular-nums sm:inline">
        {unit.mature} mature
      </span>
    </li>
  );
}

export function CourseMap() {
  const { data, failed, load } = useAuthedJson("/api/map", mapDataSchema);
  useRevalidate(load);

  if (!data) return <PageStatus retry={failed ? load : null} />;

  const { chapters, counts } = data;
  const currentChapterId = chapters.find((chapter) =>
    chapter.units.some((unit) => unit.status === "current"),
  )?.id;
  const courseComplete =
    chapters.length > 0 &&
    chapters.every((chapter) => chapter.units.every((u) => u.status === "done"));

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-ink text-2xl font-semibold">Course map</h1>
          <p className="text-ink-muted mt-1 text-sm">
            {courseComplete ? (
              "Every unit is done — nice work."
            ) : (
              <>
                <RollingNumber value={counts.due} /> due now ·{" "}
                <RollingNumber value={counts.newAvailable} /> new available
              </>
            )}
          </p>
        </div>
        <a
          href="/study"
          onClick={(event) => navigateOnClick(event, "/study")}
          className="bg-accent text-paper focus-visible:ring-accent focus-visible:ring-offset-surface inline-flex min-h-11 shrink-0 items-center justify-center rounded-md px-4 text-sm font-medium transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          Start studying
        </a>
      </div>

      <div className="space-y-3">
        {chapters.map((chapter, i) => {
          const isCurrentChapter = chapter.id === currentChapterId;
          const isLastChapter = i === chapters.length - 1;
          const startsTrack = chapter.kind !== chapters[i - 1]?.kind;

          return (
            <Fragment key={chapter.id}>
              {startsTrack && (
                <h2 className="text-ink-muted px-1 pt-5 pb-1 text-xs font-semibold tracking-widest uppercase first:pt-0">
                  {TRACK_LABELS[chapter.kind]}
                </h2>
              )}
              <details
                open={isCurrentChapter || (courseComplete && isLastChapter)}
                className={`group bg-surface overflow-hidden rounded-lg border ${
                  isCurrentChapter ? "border-accent/50" : "border-hairline"
                }`}
              >
                <summary className="focus-visible:ring-accent flex cursor-pointer list-none items-center gap-3 p-4 select-none focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset sm:gap-4 [&::-webkit-details-marker]:hidden">
                  <span
                    className="text-ink-muted/30 hidden shrink-0 text-3xl leading-none font-light tabular-nums sm:inline sm:text-4xl"
                    aria-hidden="true"
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-ink truncate font-medium">{chapter.title}</h3>
                      <span className="text-ink-muted shrink-0 text-sm tabular-nums">
                        {chapter.introduced}
                        <span className="opacity-60">/{chapter.total}</span>
                      </span>
                    </div>
                    <div className="mt-2">
                      <ProgressBar value={chapter.introduced} total={chapter.total} />
                    </div>
                  </div>
                  <DisclosureChevron />
                </summary>

                <ul className="border-hairline border-t">
                  {chapter.units.map((unit, j) => (
                    <UnitRow
                      key={unit.id}
                      unit={unit}
                      previousStatus={chapter.units[j - 1]?.status}
                      isLast={j === chapter.units.length - 1}
                    />
                  ))}
                </ul>
              </details>
            </Fragment>
          );
        })}
      </div>
    </>
  );
}
