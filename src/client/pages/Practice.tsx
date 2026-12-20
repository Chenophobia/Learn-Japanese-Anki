import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { type PracticeData, practiceDataSchema } from "../../shared/api.ts";
import {
  deferPracticeCard,
  nextPracticeCard,
  startPracticeDeck,
} from "../../shared/practice-deck.ts";
import {
  cardsInPlay,
  encodeTopicSelection,
  parseTopicSelection,
  resolveTopicSelection,
  selectedCardIds,
} from "../../shared/practice-topics.ts";
import { useAutoPlaySound } from "../audio/useAutoPlaySound.ts";
import { useCardAudioPanel } from "../audio/useCardAudioPanel.tsx";
import { AutoPlayToggle } from "../components/AutoPlayToggle.tsx";
import { BottomActionBar } from "../components/BottomActionBar.tsx";
import { CardStack } from "../components/CardStack.tsx";
import { ShowAnswerButton } from "../components/ShowAnswerButton.tsx";
import { TopicPicker } from "../components/TopicPicker.tsx";
import { WeakSpotsToggle } from "../components/WeakSpotsToggle.tsx";
import { isActivatableTarget } from "../shell/keyboard.ts";
import { readJson } from "../shell/readJson.ts";
import { navigateOnClick } from "../shell/router.ts";
import { useCardReveal } from "../shell/useCardReveal.ts";

const STORAGE_KEY = "learn-japanese:practice-topics";

function readStoredTopicIds(): number[] {
  return parseTopicSelection(window.localStorage.getItem(STORAGE_KEY) ?? "");
}

function persistPracticeState(topicIds: readonly number[], weakSpotsOn: boolean): void {
  const encoded = encodeTopicSelection(topicIds);
  window.localStorage.setItem(STORAGE_KEY, encoded);
  const url = new URL(window.location.href);
  url.searchParams.set("topics", encoded);
  url.searchParams.delete("kind");
  if (weakSpotsOn) url.searchParams.set("weak", "1");
  else url.searchParams.delete("weak");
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

function ChooseATopic() {
  return (
    <p className="text-ink-muted border-hairline bg-surface rounded-lg border p-6 text-center text-sm">
      Choose at least one topic to start practising.
    </p>
  );
}

function NoWeakSpots({ onTurnOff }: { onTurnOff: () => void }) {
  return (
    <div className="border-hairline bg-surface flex flex-col items-center gap-3 rounded-2xl border p-10 text-center">
      <p className="text-ink text-xl font-semibold">No weak spots here</p>
      <p className="text-ink-muted max-w-sm text-sm">
        None of your chosen topics have a card you've missed yet.
      </p>
      <button
        type="button"
        onClick={onTurnOff}
        className="text-accent focus-visible:ring-accent mt-2 rounded-sm text-sm font-medium underline underline-offset-2 hover:opacity-80 focus-visible:ring-2 focus-visible:outline-none"
      >
        Turn off Weak spots
      </button>
    </div>
  );
}

function summaryLine(cardCount: number, topicCount: number, weakSpotsOn: boolean): string {
  const noun = weakSpotsOn ? "weak spot" : "card";
  const cardWord = `${cardCount} ${noun}${cardCount === 1 ? "" : "s"}`;
  const topicWord = `${topicCount} topic${topicCount === 1 ? "" : "s"}`;
  return `${cardWord} from ${topicWord}`;
}

function missedLine(missCount: number, lastMissedAt: string | null): string {
  const times = `${missCount} time${missCount === 1 ? "" : "s"}`;
  const lastOn = lastMissedAt ? `, last on ${lastMissedAt.slice(0, 10)}` : "";
  return `Missed ${times}${lastOn}`;
}

type PracticeItem = PracticeData["cards"][number];

function PracticeRound({
  item,
  revealed,
  reveal,
  next,
  againSoon,
  audio,
  voiceCredit,
  summary,
  showMissed,
  autoPlaySound,
  toggleAutoPlaySound,
}: {
  item: PracticeItem;
  revealed: boolean;
  reveal: () => void;
  next: () => void;
  againSoon: () => void;
  audio: ReactNode;
  voiceCredit: ReactNode;
  summary: string;
  showMissed: boolean;
  autoPlaySound: boolean;
  toggleAutoPlaySound: () => void;
}) {
  return (
    <>
      <p className="text-ink-muted mb-3 flex items-baseline justify-between gap-3 text-sm">
        <span>{summary}</span>
        <AutoPlayToggle on={autoPlaySound} onToggle={toggleAutoPlaySound} />
      </p>

      <CardStack item={item} revealed={revealed} onReveal={reveal} audio={audio} />
      {voiceCredit}
      {showMissed && (
        <p className="text-ink-muted mt-2 text-center text-xs opacity-70">
          {missedLine(item.missCount, item.lastMissedAt)}
        </p>
      )}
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

export function Practice() {
  const [data, setData] = useState<PracticeData | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[] | null>(null);
  const [weakSpotsOn, setWeakSpotsOn] = useState(false);
  const [turn, setTurn] = useState(0);
  const [deckState, setDeckState] = useState<{ currentId: number; queue: number[] } | null>(null);
  const [autoPlaySound, toggleAutoPlaySound] = useAutoPlaySound();

  useEffect(() => {
    void fetch("/api/practice").then((res) => {
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      void readJson(res, practiceDataSchema).then((loaded) => {
        const initialTopics = resolveTopicSelection(
          new URLSearchParams(window.location.search),
          loaded.chapters,
          readStoredTopicIds(),
        );
        const initialWeak = new URLSearchParams(window.location.search).get("weak") === "1";
        persistPracticeState(initialTopics, initialWeak);
        setData(loaded);
        setSelectedIds(initialTopics);
        setWeakSpotsOn(initialWeak);
      });
    });
  }, []);

  const selectTopics = useCallback(
    (ids: number[]) => {
      persistPracticeState(ids, weakSpotsOn);
      setSelectedIds(ids);
    },
    [weakSpotsOn],
  );

  const setWeakSpots = useCallback(
    (on: boolean) => {
      if (selectedIds) persistPracticeState(selectedIds, on);
      setWeakSpotsOn(on);
    },
    [selectedIds],
  );

  const toggleWeakSpots = useCallback(() => {
    setWeakSpots(!weakSpotsOn);
  }, [setWeakSpots, weakSpotsOn]);

  const topicCardIds = useMemo(
    () => (data && selectedIds ? selectedCardIds(data.cards, selectedIds) : []),
    [data, selectedIds],
  );

  const cardIds = useMemo(
    () => (data && selectedIds ? cardsInPlay(data.cards, selectedIds, weakSpotsOn) : []),
    [data, selectedIds, weakSpotsOn],
  );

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

  if (!data || !selectedIds) return <p className="text-ink-muted text-sm">Loading…</p>;

  if (data.chapters.length === 0) return <NoPracticeYet />;

  let body: ReactNode;
  if (topicCardIds.length === 0) {
    body = <ChooseATopic />;
  } else if (weakSpotsOn && cardIds.length === 0) {
    body = <NoWeakSpots onTurnOff={() => setWeakSpots(false)} />;
  } else if (!currentItem) {
    body = <p className="text-ink-muted text-sm">Loading…</p>;
  } else {
    body = (
      <PracticeRound
        item={currentItem}
        revealed={revealed}
        reveal={reveal}
        next={next}
        againSoon={againSoon}
        audio={playButton}
        voiceCredit={voiceCredit}
        summary={summaryLine(cardIds.length, selectedIds.length, weakSpotsOn)}
        showMissed={weakSpotsOn && revealed && currentItem.missCount > 0}
        autoPlaySound={autoPlaySound}
        toggleAutoPlaySound={toggleAutoPlaySound}
      />
    );
  }

  return (
    <>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <TopicPicker chapters={data.chapters} selected={selectedIds} onChange={selectTopics} />
        </div>
        <div className="shrink-0 pt-4">
          <WeakSpotsToggle on={weakSpotsOn} onToggle={toggleWeakSpots} />
        </div>
      </div>
      {body}
    </>
  );
}
