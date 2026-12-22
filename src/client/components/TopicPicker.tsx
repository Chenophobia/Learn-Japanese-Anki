import { useEffect, useRef } from "react";
import type { PracticeChapter } from "../../shared/api.ts";
import type { UnitKind } from "../../shared/cards.ts";
import { learnedTopicIds, topicIdsOfKind } from "../../shared/practice-topics.ts";
import { DisclosureChevron } from "./DisclosureChevron.tsx";

const KIND_SHORTCUTS: ReadonlyArray<{ kind: UnitKind; label: string }> = [
  { kind: "kana", label: "Kana" },
  { kind: "kanji", label: "Kanji" },
  { kind: "vocab", label: "Vocab" },
  { kind: "grammar", label: "Grammar" },
];

const SHORTCUT_CLASS =
  "focus-visible:ring-accent bg-surface text-ink-muted border-hairline hover:text-ink inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40";

const CHECK_LABEL_CLASS = "text-ink-muted flex min-h-11 items-center gap-2 text-sm";
const CHECK_INPUT_CLASS = "accent-accent rounded";

function summaryLabel(chapters: PracticeChapter[], selected: readonly number[]): string {
  if (selected.length === 0) return "No topics chosen";
  const learned = learnedTopicIds(chapters);
  const chosen = new Set(selected);
  if (learned.length > 0 && learned.every((id) => chosen.has(id))) return "All topics chosen";
  return `${selected.length} topic${selected.length === 1 ? "" : "s"} chosen`;
}

function ChapterSection({
  chapter,
  selected,
  onChange,
}: {
  chapter: PracticeChapter;
  selected: readonly number[];
  onChange: (ids: number[]) => void;
}) {
  const chosen = new Set(selected);
  const topicIds = chapter.topics.map((topic) => topic.id);
  const allSelected = topicIds.every((id) => chosen.has(id));
  const someSelected = topicIds.some((id) => chosen.has(id));
  const partial = someSelected && !allSelected;

  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = partial;
  }, [partial]);

  function toggleChapter() {
    if (allSelected) {
      const rest = new Set(topicIds);
      onChange(selected.filter((id) => !rest.has(id)));
    } else {
      onChange([...new Set([...selected, ...topicIds])]);
    }
  }

  function toggleTopic(id: number) {
    if (chosen.has(id)) onChange(selected.filter((x) => x !== id));
    else onChange([...selected, id]);
  }

  return (
    <div className="flex flex-col gap-2">
      <label className={`${CHECK_LABEL_CLASS} text-ink font-medium`}>
        <input
          ref={ref}
          type="checkbox"
          checked={allSelected}
          onChange={toggleChapter}
          className={CHECK_INPUT_CLASS}
        />
        <span className="min-w-0 truncate">{chapter.title}</span>
      </label>
      <div className="ml-6 flex flex-col gap-2">
        {chapter.topics.map((topic) => (
          <label key={topic.id} className={CHECK_LABEL_CLASS}>
            <input
              type="checkbox"
              checked={chosen.has(topic.id)}
              onChange={() => toggleTopic(topic.id)}
              className={CHECK_INPUT_CLASS}
            />
            <span className="min-w-0 truncate">{topic.title}</span>
            <span className="text-ink-muted/60 shrink-0 tabular-nums">({topic.learned})</span>
          </label>
        ))}
      </div>
    </div>
  );
}

export function TopicPicker({
  chapters,
  selected,
  onChange,
}: {
  chapters: PracticeChapter[];
  selected: readonly number[];
  onChange: (ids: number[]) => void;
}) {
  return (
    <details className="border-hairline bg-surface group mb-3 rounded-lg border">
      <summary className="focus-visible:ring-accent flex cursor-pointer list-none items-center gap-3 p-4 select-none focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
        <span className="text-ink min-w-0 flex-1 truncate text-sm font-medium">
          {summaryLabel(chapters, selected)}
        </span>
        <DisclosureChevron />
      </summary>

      <div className="border-hairline max-h-28 overflow-y-auto border-t p-4">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onChange(learnedTopicIds(chapters))}
              className={SHORTCUT_CLASS}
            >
              All
            </button>
            <button type="button" onClick={() => onChange([])} className={SHORTCUT_CLASS}>
              None
            </button>
            {KIND_SHORTCUTS.map(({ kind, label }) => {
              const ids = topicIdsOfKind(chapters, kind);
              return (
                <button
                  key={kind}
                  type="button"
                  disabled={ids.length === 0}
                  onClick={() => onChange(ids)}
                  className={SHORTCUT_CLASS}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {chapters.map((chapter) => (
            <ChapterSection
              key={chapter.id}
              chapter={chapter}
              selected={selected}
              onChange={onChange}
            />
          ))}
        </div>
      </div>
    </details>
  );
}
