import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { type PracticeData, practiceDataSchema } from "../../shared/api.ts";
import type { AudioManifest } from "../../shared/card-audio.ts";
import { listeningPool } from "../../shared/listening.ts";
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
import { type SentenceItem, sentencePool } from "../../shared/sentences.ts";
import { useAudioManifest } from "../audio/manifest.ts";
import { useAutoPlaySound } from "../audio/useAutoPlaySound.ts";
import { useCardAudioPanel } from "../audio/useCardAudioPanel.tsx";
import { AutoPlayToggle } from "../components/AutoPlayToggle.tsx";
import { BottomActionBar } from "../components/BottomActionBar.tsx";
import { CardStack } from "../components/CardStack.tsx";
import { ListeningRound } from "../components/ListeningRound.tsx";
import { type ModeOption, ModeSwitch } from "../components/ModeSwitch.tsx";
import { SentenceRound } from "../components/SentenceRound.tsx";
import { ShowAnswerButton } from "../components/ShowAnswerButton.tsx";
import { TopicPicker } from "../components/TopicPicker.tsx";
import { WeakSpotsToggle } from "../components/WeakSpotsToggle.tsx";
import { isActivatableTarget } from "../shell/keyboard.ts";
import { readJson } from "../shell/readJson.ts";
import { navigateOnClick } from "../shell/router.ts";
import { useCardReveal } from "../shell/useCardReveal.ts";

const STORAGE_KEY = "learn-japanese:practice-topics";

type PracticeMode = "cards" | "listening" | "sentences";

const MODE_OPTIONS: readonly ModeOption<PracticeMode>[] = [
  { value: "cards", label: "Cards" },
  { value: "listening", label: "Listening" },
  { value: "sentences", label: "Sentences" },
];

const MODE_PARAM: Record<PracticeMode, string | null> = {
  cards: null,
  listening: "listen",
  sentences: "sentences",
};

function modeFromParam(param: string | null): PracticeMode {
  if (param === "listen") return "listening";
  if (param === "sentences") return "sentences";
  return "cards";
}

function readStoredTopicIds(): number[] {
  return parseTopicSelection(window.localStorage.getItem(STORAGE_KEY) ?? "");
}

function persistPracticeState(
  topicIds: readonly number[],
  weakSpotsOn: boolean,
  mode: PracticeMode,
): void {
  const encoded = encodeTopicSelection(topicIds);
  window.localStorage.setItem(STORAGE_KEY, encoded);
  const url = new URL(window.location.href);
  url.searchParams.set("topics", encoded);
  url.searchParams.delete("kind");
  if (weakSpotsOn) url.searchParams.set("weak", "1");
  else url.searchParams.delete("weak");
  const modeParam = MODE_PARAM[mode];
  if (modeParam) url.searchParams.set("mode", modeParam);
  else url.searchParams.delete("mode");
  window.history.replaceState(null, "", `${url.pathname}${url.search}`);
}

function Loading() {
  return <p className="text-ink-muted text-sm">Loading…</p>;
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

function NothingToHear({ onBackToCards }: { onBackToCards: () => void }) {
  return (
    <div className="border-hairline bg-surface flex flex-col items-center gap-3 rounded-2xl border p-10 text-center">
      <p className="text-ink text-xl font-semibold">Nothing to hear yet</p>
      <p className="text-ink-muted max-w-sm text-sm">Nothing here can be heard yet.</p>
      <button
        type="button"
        onClick={onBackToCards}
        className="text-accent focus-visible:ring-accent mt-2 rounded-sm text-sm font-medium underline underline-offset-2 hover:opacity-80 focus-visible:ring-2 focus-visible:outline-none"
      >
        Back to Cards
      </button>
    </div>
  );
}

function NoSentences() {
  return (
    <div className="border-hairline bg-surface flex flex-col items-center gap-3 rounded-2xl border p-10 text-center">
      <p className="text-ink text-xl font-semibold">No sentences here yet</p>
      <p className="text-ink-muted max-w-sm text-sm">
        The chosen topics have no example sentences, or only very short ones. Choose other topics
        above to find longer ones.
      </p>
    </div>
  );
}

function summaryLine(cardCount: number, topicCount: number, weakSpotsOn: boolean): string {
  const noun = weakSpotsOn ? "weak spot" : "card";
  const cardWord = `${cardCount} ${noun}${cardCount === 1 ? "" : "s"}`;
  const topicWord = `${topicCount} topic${topicCount === 1 ? "" : "s"}`;
  return `${cardWord} from ${topicWord}`;
}

function audibleLine(count: number): string {
  return `${count} card${count === 1 ? "" : "s"} can be heard`;
}

function sentenceCountLine(count: number): string {
  return `${count} sentence${count === 1 ? "" : "s"} in play`;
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
      <p className="text-ink-muted compact:mb-0 short:sr-only mb-3 flex items-center justify-between gap-3 text-sm">
        <span className="compact:sr-only">{summary}</span>
        <AutoPlayToggle on={autoPlaySound} onToggle={toggleAutoPlaySound} />
      </p>

      <div data-testid="card-area" className="flex min-h-0 flex-1 flex-col">
        <CardStack
          item={item}
          revealed={revealed}
          onReveal={reveal}
          audio={audio}
          extraBack={
            showMissed && (
              <p data-card-overflow className="text-ink-muted text-xs opacity-70">
                {missedLine(item.missCount, item.lastMissedAt)}
              </p>
            )
          }
        />
        {voiceCredit}
        <p className="text-ink-muted compact:hidden mt-2 text-center text-xs opacity-70">
          Practice doesn't affect your review schedule.
        </p>
      </div>

      <BottomActionBar>
        {revealed ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={next}
              className="bg-ink text-paper focus-visible:ring-accent focus-visible:ring-offset-paper short:py-2.5 rounded-lg py-3.5 text-base font-medium transition-[opacity,transform] hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.97]"
            >
              Next
              <span className="ml-1.5 hidden text-sm opacity-70 sm:inline">(space)</span>
            </button>
            <button
              type="button"
              onClick={againSoon}
              className="border-hairline text-ink-muted hover:text-ink focus-visible:ring-accent focus-visible:ring-offset-paper short:py-2.5 rounded-lg border py-3.5 text-base font-medium transition-[opacity,transform] hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.97]"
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

function ListeningBody({
  manifest,
  listeningIds,
  currentItem,
  allCards,
  turn,
  onCorrect,
  onWrong,
  onBackToCards,
}: {
  manifest: AudioManifest | null;
  listeningIds: number[];
  currentItem: PracticeItem | null;
  allCards: readonly PracticeItem[];
  turn: number;
  onCorrect: () => void;
  onWrong: () => void;
  onBackToCards: () => void;
}) {
  if (!manifest) return <Loading />;
  if (listeningIds.length === 0) return <NothingToHear onBackToCards={onBackToCards} />;
  if (!currentItem) return <Loading />;
  return (
    <>
      <p className="text-ink-muted mb-3 text-sm">{audibleLine(listeningIds.length)}</p>
      <ListeningRound
        key={listeningIds.join(",")}
        item={currentItem}
        allCards={allCards}
        manifest={manifest}
        turnKey={turn}
        onCorrect={onCorrect}
        onWrong={onWrong}
      />
    </>
  );
}

function SentenceBody({
  manifest,
  sentences,
  currentId,
  turn,
  onCorrect,
  onWrong,
}: {
  manifest: AudioManifest | null;
  sentences: readonly SentenceItem<PracticeItem>[];
  currentId: number | null;
  turn: number;
  onCorrect: () => void;
  onWrong: () => void;
}) {
  if (sentences.length === 0) return <NoSentences />;
  const current = sentences.find((sentence) => sentence.cardId === currentId) ?? null;
  if (!current) return <Loading />;
  return (
    <>
      <p className="text-ink-muted mb-3 text-sm">{sentenceCountLine(sentences.length)}</p>
      <SentenceRound
        key={sentences.map((sentence) => sentence.cardId).join(",")}
        item={current}
        allItems={sentences}
        manifest={manifest}
        turnKey={turn}
        onCorrect={onCorrect}
        onWrong={onWrong}
      />
    </>
  );
}

export function Practice() {
  const [data, setData] = useState<PracticeData | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[] | null>(null);
  const [weakSpotsOn, setWeakSpotsOn] = useState(false);
  const [mode, setMode] = useState<PracticeMode>("cards");
  const [turn, setTurn] = useState(0);
  const [deckState, setDeckState] = useState<{ currentId: number; queue: number[] } | null>(null);
  const [autoPlaySound, toggleAutoPlaySound] = useAutoPlaySound();
  const manifest = useAudioManifest();

  useEffect(() => {
    void fetch("/api/practice").then((res) => {
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      void readJson(res, practiceDataSchema).then((loaded) => {
        const params = new URLSearchParams(window.location.search);
        const initialTopics = resolveTopicSelection(params, loaded.chapters, readStoredTopicIds());
        const initialWeak = params.get("weak") === "1";
        const initialMode = modeFromParam(params.get("mode"));
        persistPracticeState(initialTopics, initialWeak, initialMode);
        setData(loaded);
        setSelectedIds(initialTopics);
        setWeakSpotsOn(initialWeak);
        setMode(initialMode);
      });
    });
  }, []);

  const selectTopics = useCallback(
    (ids: number[]) => {
      persistPracticeState(ids, weakSpotsOn, mode);
      setSelectedIds(ids);
    },
    [weakSpotsOn, mode],
  );

  const setWeakSpots = useCallback(
    (on: boolean) => {
      if (selectedIds) persistPracticeState(selectedIds, on, mode);
      setWeakSpotsOn(on);
    },
    [selectedIds, mode],
  );

  const toggleWeakSpots = useCallback(() => {
    setWeakSpots(!weakSpotsOn);
  }, [setWeakSpots, weakSpotsOn]);

  const changeMode = useCallback(
    (nextMode: PracticeMode) => {
      if (selectedIds) persistPracticeState(selectedIds, weakSpotsOn, nextMode);
      setMode(nextMode);
    },
    [selectedIds, weakSpotsOn],
  );

  const topicCardIds = useMemo(
    () => (data && selectedIds ? selectedCardIds(data.cards, selectedIds) : []),
    [data, selectedIds],
  );

  const cardIds = useMemo(
    () => (data && selectedIds ? cardsInPlay(data.cards, selectedIds, weakSpotsOn) : []),
    [data, selectedIds, weakSpotsOn],
  );

  const listeningIds = useMemo(
    () =>
      mode === "listening" && data && manifest ? listeningPool(data.cards, manifest, cardIds) : [],
    [mode, data, manifest, cardIds],
  );

  const sentenceItems = useMemo(
    () => (mode === "sentences" && data ? sentencePool(data.cards, cardIds) : []),
    [mode, data, cardIds],
  );

  const activePool = useMemo(() => {
    if (mode === "listening") return listeningIds;
    if (mode === "sentences") return sentenceItems.map((sentence) => sentence.cardId);
    return cardIds;
  }, [mode, listeningIds, sentenceItems, cardIds]);

  useEffect(() => {
    if (activePool.length === 0) {
      setDeckState(null);
      return;
    }
    setDeckState(startPracticeDeck(activePool, Math.random));
    setTurn((t) => t + 1);
  }, [activePool]);

  const next = useCallback(() => {
    setDeckState((prev) => (prev ? nextPracticeCard(prev, activePool, Math.random) : prev));
    setTurn((t) => t + 1);
  }, [activePool]);

  const againSoon = useCallback(() => {
    setDeckState((prev) =>
      prev ? nextPracticeCard(deferPracticeCard(prev, Math.random), activePool, Math.random) : prev,
    );
    setTurn((t) => t + 1);
  }, [activePool]);

  const currentItem = useMemo(
    () => (deckState ? (data?.cards.find((c) => c.cardId === deckState.currentId) ?? null) : null),
    [deckState, data],
  );

  const { play, playButton, voiceCredit } = useCardAudioPanel(
    mode === "cards" ? currentItem : null,
  );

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
    active: mode === "cards" && currentItem !== null,
    autoPlaySound,
    play,
    onAfterReveal,
  });

  if (!data || !selectedIds) return <Loading />;

  if (data.chapters.length === 0) return <NoPracticeYet />;

  let body: ReactNode;
  let showingPracticeRound = false;
  if (topicCardIds.length === 0) {
    body = <ChooseATopic />;
  } else if (weakSpotsOn && cardIds.length === 0) {
    body = <NoWeakSpots onTurnOff={() => setWeakSpots(false)} />;
  } else if (mode === "listening") {
    body = (
      <ListeningBody
        manifest={manifest}
        listeningIds={listeningIds}
        currentItem={currentItem}
        allCards={data.cards}
        turn={turn}
        onCorrect={next}
        onWrong={againSoon}
        onBackToCards={() => changeMode("cards")}
      />
    );
  } else if (mode === "sentences") {
    body = (
      <SentenceBody
        manifest={manifest}
        sentences={sentenceItems}
        currentId={deckState?.currentId ?? null}
        turn={turn}
        onCorrect={next}
        onWrong={againSoon}
      />
    );
  } else if (!currentItem) {
    body = <Loading />;
  } else {
    showingPracticeRound = true;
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
      <div className="short:flex short:items-start short:gap-3">
        <div className="compact:mb-0 mb-3 short:shrink-0">
          <ModeSwitch value={mode} options={MODE_OPTIONS} onChange={changeMode} />
        </div>
        <div className="flex items-start gap-3 short:contents">
          <div className="min-w-0 flex-1">
            <TopicPicker chapters={data.chapters} selected={selectedIds} onChange={selectTopics} />
          </div>
          <div className="compact:pt-0 shrink-0 pt-4">
            <WeakSpotsToggle on={weakSpotsOn} onToggle={toggleWeakSpots} />
          </div>
        </div>
        {showingPracticeRound && (
          <div className="short:flex hidden shrink-0 items-center">
            <AutoPlayToggle on={autoPlaySound} onToggle={toggleAutoPlaySound} />
          </div>
        )}
      </div>
      {body}
    </>
  );
}
