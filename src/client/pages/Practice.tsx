import { useCallback, useEffect, useMemo, useState } from "react";
import { type PracticeData, practiceDataSchema } from "../../shared/api.ts";
import { PRACTICE_KINDS, type PracticeKind, practiceKindSchema } from "../../shared/cards.ts";
import {
  deferPracticeCard,
  nextPracticeCard,
  startPracticeDeck,
} from "../../shared/practice-deck.ts";
import { useAutoPlaySound } from "../audio/useAutoPlaySound.ts";
import { useCardAudioPanel } from "../audio/useCardAudioPanel.tsx";
import { AutoPlayToggle } from "../components/AutoPlayToggle.tsx";
import { BottomActionBar } from "../components/BottomActionBar.tsx";
import { CardStack } from "../components/CardStack.tsx";
import { ShowAnswerButton } from "../components/ShowAnswerButton.tsx";
import { isActivatableTarget } from "../shell/keyboard.ts";
import { readJson } from "../shell/readJson.ts";
import { navigateOnClick } from "../shell/router.ts";
import { useCardReveal } from "../shell/useCardReveal.ts";

type Counts = PracticeData["counts"];

const KIND_LABELS: Record<PracticeKind, string> = {
  all: "All",
  kana: "Kana",
  kanji: "Kanji",
  vocab: "Vocab",
  grammar: "Grammar",
};

function totalLearned(counts: Counts): number {
  return counts.kana + counts.kanji + counts.vocab + counts.grammar;
}

function readKindFromLocation(): PracticeKind {
  const parsed = practiceKindSchema.safeParse(
    new URLSearchParams(window.location.search).get("kind"),
  );
  return parsed.success ? parsed.data : "all";
}

function writeKindToLocation(kind: PracticeKind): void {
  const url = new URL(window.location.href);
  if (kind === "all") url.searchParams.delete("kind");
  else url.searchParams.set("kind", kind);
  window.history.replaceState(null, "", `${url.pathname}${url.search}`);
}

function NoPracticeYet() {
  return (
    <div className="border-hairline bg-surface flex flex-col items-center gap-3 rounded-2xl border p-10 text-center">
      <p className="text-ink text-xl font-semibold">Nothing to practice yet</p>
      <p className="text-ink-muted max-w-sm text-sm">
        Once you've studied a few cards, they'll show up here so you can revisit them any time.
      </p>
      <a
        href="/study"
        onClick={(event) => navigateOnClick(event, "/study")}
        className="text-accent focus-visible:ring-accent mt-2 rounded-sm text-sm font-medium underline underline-offset-2 hover:opacity-80 focus-visible:ring-2 focus-visible:outline-none"
      >
        Go to Study
      </a>
    </div>
  );
}

function KindFilter({
  kind,
  counts,
  onSelect,
}: {
  kind: PracticeKind;
  counts: Counts;
  onSelect: (kind: PracticeKind) => void;
}) {
  return (
    <fieldset className="mb-3 flex flex-wrap gap-1.5 border-0 p-0">
      <legend className="sr-only">Filter by kind</legend>
      {PRACTICE_KINDS.map((option) => {
        const disabled = option !== "all" && counts[option] === 0;
        const selected = option === kind;
        return (
          <button
            key={option}
            type="button"
            disabled={disabled}
            aria-pressed={selected}
            onClick={() => onSelect(option)}
            className={`focus-visible:ring-accent rounded-full px-3 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 ${
              selected
                ? "bg-accent text-paper"
                : "bg-surface text-ink-muted border-hairline hover:text-ink border"
            }`}
          >
            {KIND_LABELS[option]}
          </button>
        );
      })}
    </fieldset>
  );
}

export function Practice() {
  const [kind, setKind] = useState<PracticeKind>(() => readKindFromLocation());
  const [data, setData] = useState<PracticeData | null>(null);
  const [turn, setTurn] = useState(0);
  const [deckState, setDeckState] = useState<{ currentId: number; queue: number[] } | null>(null);
  const [autoPlaySound, toggleAutoPlaySound] = useAutoPlaySound();

  const selectKind = useCallback((next: PracticeKind) => {
    setKind(next);
    writeKindToLocation(next);
  }, []);

  useEffect(() => {
    setData(null);
    void fetch(`/api/practice?kind=${kind}`).then((res) => {
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      void readJson(res, practiceDataSchema).then(setData);
    });
  }, [kind]);

  useEffect(() => {
    if (!data || kind === "all" || data.cards.length > 0) return;
    if (totalLearned(data.counts) > 0) selectKind("all");
  }, [data, kind, selectKind]);

  const cardIds = useMemo(() => data?.cards.map((c) => c.cardId) ?? [], [data]);

  useEffect(() => {
    if (cardIds.length === 0) {
      setDeckState(null);
      return;
    }
    setDeckState(startPracticeDeck(cardIds, Math.random));
    setTurn((t) => t + 1);
  }, [cardIds]);

  const next = useCallback(() => {
    setDeckState((prev) => (prev ? nextPracticeCard(prev, cardIds, Math.random) : prev));
    setTurn((t) => t + 1);
  }, [cardIds]);

  const againSoon = useCallback(() => {
    setDeckState((prev) =>
      prev ? nextPracticeCard(deferPracticeCard(prev, Math.random), cardIds, Math.random) : prev,
    );
    setTurn((t) => t + 1);
  }, [cardIds]);

  const currentItem = useMemo(
    () => (deckState ? (data?.cards.find((c) => c.cardId === deckState.currentId) ?? null) : null),
    [deckState, data],
  );

  const { play, playButton, voiceCredit } = useCardAudioPanel(currentItem);

  const onAfterReveal = useCallback(
    (event: KeyboardEvent) => {
      if ((event.key === " " || event.key === "Enter") && !isActivatableTarget(event.target)) {
        event.preventDefault();
        next();
      }
    },
    [next],
  );

  const { revealed, reveal } = useCardReveal(turn, {
    active: currentItem !== null,
    autoPlaySound,
    play,
    onAfterReveal,
  });

  if (!data) return <p className="text-ink-muted text-sm">Loading…</p>;

  if (totalLearned(data.counts) === 0) return <NoPracticeYet />;

  if (!currentItem) return <p className="text-ink-muted text-sm">Loading…</p>;

  return (
    <>
      <KindFilter kind={kind} counts={data.counts} onSelect={selectKind} />

      <p className="text-ink-muted mb-3 flex items-baseline justify-between gap-3 text-sm">
        <span>
          {data.cards.length} card{data.cards.length === 1 ? "" : "s"} in this selection
        </span>
        <AutoPlayToggle on={autoPlaySound} onToggle={toggleAutoPlaySound} />
      </p>

      <CardStack item={currentItem} revealed={revealed} onReveal={reveal} audio={playButton} />
      {voiceCredit}
      <p className="text-ink-muted mt-2 text-center text-xs opacity-70">
        Practice doesn't affect your review schedule.
      </p>

      <BottomActionBar>
        {revealed ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={next}
              className="bg-ink text-paper focus-visible:ring-accent focus-visible:ring-offset-paper rounded-lg py-3.5 text-base font-medium transition-[opacity,transform] hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.97]"
            >
              Next
              <span className="ml-1.5 hidden text-sm opacity-70 sm:inline">(space)</span>
            </button>
            <button
              type="button"
              onClick={againSoon}
              className="border-hairline text-ink-muted hover:text-ink focus-visible:ring-accent focus-visible:ring-offset-paper rounded-lg border py-3.5 text-base font-medium transition-[opacity,transform] hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.97]"
            >
              Again soon
            </button>
          </div>
        ) : (
          <ShowAnswerButton onReveal={reveal} />
        )}
      </BottomActionBar>
    </>
  );
}
