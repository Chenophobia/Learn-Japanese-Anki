import { type JSX, useCallback, useEffect, useRef, useState } from "react";
import type { AudioManifest } from "../../shared/card-audio.ts";
import type { CardFaces } from "../../shared/cards.ts";
import { buildListeningChoices, type ListeningChoice } from "../../shared/listening.ts";
import { useCardAudio } from "../audio/useCardAudio.ts";
import { isActivatableTarget, isEditableTarget, isModifiedOrRepeat } from "../shell/keyboard.ts";
import { BottomActionBar } from "./BottomActionBar.tsx";
import { PlaySoundButton } from "./PlaySoundButton.tsx";
import { BackFace, FrontFace } from "./StudyCard.tsx";

type ListeningItem = CardFaces & { cardId: number };

function handleBeforeAnswer(event: KeyboardEvent, pick: (index: number) => void): void {
  const index = Number(event.key) - 1;
  if (!Number.isInteger(index) || index < 0) return;
  event.preventDefault();
  pick(index);
}

function handleAfterAnswer(event: KeyboardEvent, advance: () => void): void {
  if ((event.key !== " " && event.key !== "Enter") || isActivatableTarget(event.target)) return;
  event.preventDefault();
  advance();
}

function choiceStateClass(answered: boolean, choice: ListeningChoice, picked: boolean): string {
  if (!answered) return "text-ink border-hairline hover:border-ink/40";
  if (choice.correct) return "bg-good border-transparent text-paper";
  if (picked) return "bg-again border-transparent text-paper";
  return "text-ink-muted border-hairline opacity-70";
}

function ChoiceButton({
  choice,
  index,
  answered,
  picked,
  onPick,
}: {
  choice: ListeningChoice;
  index: number;
  answered: boolean;
  picked: boolean;
  onPick: (index: number) => void;
}) {
  return (
    <button
      type="button"
      disabled={answered}
      aria-pressed={picked}
      onClick={() => onPick(index)}
      className={`focus-visible:ring-accent flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left text-base transition-colors focus-visible:ring-2 focus-visible:outline-none ${choiceStateClass(answered, choice, picked)}`}
    >
      <span className="text-ink-muted w-5 shrink-0 text-center text-sm tabular-nums opacity-70">
        {index + 1}
      </span>
      <span className="min-w-0 break-words">{choice.text}</span>
    </button>
  );
}

function RevealedCard({ item, audio }: { item: ListeningItem; audio: JSX.Element | null }) {
  return (
    <div className="border-hairline bg-surface flex flex-col items-center gap-6 rounded-2xl border p-6 text-center sm:p-10">
      <FrontFace faces={item} />
      <div className="border-hairline w-full border-t" />
      <div className="max-w-md space-y-2">
        <BackFace faces={item} audio={audio} />
      </div>
    </div>
  );
}

export function ListeningRound({
  item,
  allCards,
  manifest,
  turnKey,
  onCorrect,
  onWrong,
}: {
  item: ListeningItem;
  allCards: readonly ListeningItem[];
  manifest: AudioManifest;
  turnKey: number;
  onCorrect: () => void;
  onWrong: () => void;
}): JSX.Element {
  const [shownTurn, setShownTurn] = useState(turnKey);
  const [choices, setChoices] = useState<ListeningChoice[]>(() =>
    buildListeningChoices(item, allCards, Math.random),
  );
  const [answered, setAnswered] = useState(false);
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });

  if (shownTurn !== turnKey) {
    setShownTurn(turnKey);
    setChoices(buildListeningChoices(item, allCards, Math.random));
    setAnswered(false);
    setPickedIndex(null);
  }

  const { available, play, playWithoutGesture } = useCardAudio(manifest, item);
  const lastAutoPlayed = useRef<number | null>(null);
  useEffect(() => {
    if (available && lastAutoPlayed.current !== turnKey) {
      playWithoutGesture();
      lastAutoPlayed.current = turnKey;
    }
  }, [turnKey, available, playWithoutGesture]);

  const pick = useCallback(
    (index: number) => {
      if (answered) return;
      const choice = choices[index];
      if (!choice) return;
      setAnswered(true);
      setPickedIndex(index);
      setScore((prev) => ({
        right: prev.right + (choice.correct ? 1 : 0),
        total: prev.total + 1,
      }));
    },
    [answered, choices],
  );

  const advance = useCallback(() => {
    if (pickedIndex === null) return;
    if (choices[pickedIndex]?.correct) onCorrect();
    else onWrong();
  }, [pickedIndex, choices, onCorrect, onWrong]);

  useEffect(() => {
    function onKeydown(event: KeyboardEvent) {
      if (isModifiedOrRepeat(event) || isEditableTarget(event.target)) return;
      if (event.key.toLowerCase() === "r") {
        event.preventDefault();
        play();
        return;
      }
      if (answered) handleAfterAnswer(event, advance);
      else handleBeforeAnswer(event, pick);
    }
    window.addEventListener("keydown", onKeydown);
    return () => window.removeEventListener("keydown", onKeydown);
  }, [answered, play, pick, advance]);

  return (
    <>
      <p className="text-ink-muted mb-3 text-sm">
        {score.right} of {score.total} right
      </p>

      {!answered && (
        <div className="mb-6 flex justify-center">
          <PlaySoundButton onPlay={play} size="lg" />
        </div>
      )}

      <div className="space-y-2">
        {choices.map((choice, index) => (
          <ChoiceButton
            key={choice.text}
            choice={choice}
            index={index}
            answered={answered}
            picked={pickedIndex === index}
            onPick={pick}
          />
        ))}
      </div>

      {answered && (
        <div className="mt-6">
          <RevealedCard item={item} audio={available ? <PlaySoundButton onPlay={play} /> : null} />
        </div>
      )}

      {answered && (
        <BottomActionBar>
          <button
            type="button"
            onClick={advance}
            className="bg-ink text-paper focus-visible:ring-accent focus-visible:ring-offset-paper w-full rounded-lg py-3.5 text-base font-medium transition-[opacity,transform] hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.97]"
          >
            Next
            <span className="ml-1.5 hidden text-sm opacity-70 sm:inline">(space)</span>
          </button>
        </BottomActionBar>
      )}
    </>
  );
}
