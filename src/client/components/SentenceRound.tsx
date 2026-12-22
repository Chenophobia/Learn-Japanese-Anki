import { type JSX, useCallback, useEffect, useState } from "react";
import type { AudioManifest } from "../../shared/card-audio.ts";
import type { CardFaces } from "../../shared/cards.ts";
import { toRomaji } from "../../shared/romaji.ts";
import {
  buildSentenceTilePool,
  type SentenceItem,
  type SentenceTile,
  sentenceAnswerCorrect,
} from "../../shared/sentences.ts";
import { useCardAudio } from "../audio/useCardAudio.ts";
import { handleAdvanceKey, isEditableTarget, isModifiedOrRepeat } from "../shell/keyboard.ts";
import { BottomActionBar } from "./BottomActionBar.tsx";
import { NextButton } from "./NextButton.tsx";
import { PlaySoundButton } from "./PlaySoundButton.tsx";
import { ReadingLine } from "./ReadingLine.tsx";

type SentenceRoundItem = SentenceItem<CardFaces & { cardId: number }>;

function TileButton({
  text,
  onTap,
  tone,
}: {
  text: string;
  onTap: () => void;
  tone: "pool" | "placed";
}) {
  const toneClass =
    tone === "pool"
      ? "text-ink border-hairline hover:border-ink/40"
      : "bg-ink text-paper border-transparent";
  return (
    <button
      type="button"
      onClick={onTap}
      className={`focus-visible:ring-accent inline-flex min-h-11 items-center justify-center rounded-lg border px-3 text-base transition-colors focus-visible:ring-2 focus-visible:outline-none ${toneClass}`}
    >
      {text}
    </button>
  );
}

function cardSummary(faces: CardFaces): { headline: string; meaning: string } | null {
  switch (faces.unitKind) {
    case "vocab":
      return { headline: faces.front.word, meaning: faces.back.meaning };
    case "grammar":
      return { headline: faces.front.pattern, meaning: faces.back.meaning };
    default:
      return null;
  }
}

function RevealedSentence({ item, audio }: { item: SentenceRoundItem; audio: JSX.Element | null }) {
  const summary = cardSummary(item);
  return (
    <div className="border-hairline bg-surface flex flex-col items-center gap-3 rounded-2xl border p-6 text-center sm:p-10">
      <ReadingLine audio={audio}>
        <p className="text-ink text-xl font-semibold">{item.japanese}</p>
      </ReadingLine>
      <p className="text-ink-muted text-sm break-words" lang="ja-Latn">
        {toRomaji(item.japanese)}
      </p>
      {summary && (
        <p className="text-ink-muted text-sm break-words">
          {summary.headline} — {summary.meaning}
        </p>
      )}
    </div>
  );
}

export function SentenceRound({
  item,
  allItems,
  manifest,
  turnKey,
  onCorrect,
  onWrong,
}: {
  item: SentenceRoundItem;
  allItems: readonly SentenceRoundItem[];
  manifest: AudioManifest | null;
  turnKey: number;
  onCorrect: () => void;
  onWrong: () => void;
}): JSX.Element {
  const [shownTurn, setShownTurn] = useState(turnKey);
  const [tiles, setTiles] = useState<SentenceTile[]>(() =>
    buildSentenceTilePool(item, allItems, Math.random),
  );
  const [answerOrder, setAnswerOrder] = useState<number[]>([]);
  const [checked, setChecked] = useState(false);
  const [correct, setCorrect] = useState(false);
  const [score, setScore] = useState({ right: 0, total: 0 });

  if (shownTurn !== turnKey) {
    setShownTurn(turnKey);
    setTiles(buildSentenceTilePool(item, allItems, Math.random));
    setAnswerOrder([]);
    setChecked(false);
  }

  const { available, play } = useCardAudio(manifest, item.japanese);

  const placeTile = useCallback(
    (id: number) => {
      if (checked) return;
      setAnswerOrder((prev) => [...prev, id]);
    },
    [checked],
  );

  const returnTile = useCallback(
    (id: number) => {
      if (checked) return;
      setAnswerOrder((prev) => prev.filter((placedId) => placedId !== id));
    },
    [checked],
  );

  const check = useCallback(() => {
    if (checked || answerOrder.length === 0) return;
    const ok = sentenceAnswerCorrect(tiles, answerOrder, item.tiles);
    setChecked(true);
    setCorrect(ok);
    setScore((prev) => ({ right: prev.right + (ok ? 1 : 0), total: prev.total + 1 }));
  }, [checked, answerOrder, tiles, item.tiles]);

  const advance = useCallback(() => {
    if (!checked) return;
    if (correct) onCorrect();
    else onWrong();
  }, [checked, correct, onCorrect, onWrong]);

  useEffect(() => {
    function onKeydown(event: KeyboardEvent) {
      if (isModifiedOrRepeat(event) || isEditableTarget(event.target)) return;
      if (checked) handleAdvanceKey(event, advance);
    }
    window.addEventListener("keydown", onKeydown);
    return () => window.removeEventListener("keydown", onKeydown);
  }, [checked, advance]);

  const placedIds = new Set(answerOrder);
  const poolTiles = tiles.filter((tile) => !placedIds.has(tile.id));
  const answerTiles = answerOrder
    .map((id) => tiles.find((tile) => tile.id === id))
    .filter((tile): tile is SentenceTile => tile !== undefined);

  return (
    <>
      <p className="text-ink-muted mb-3 text-sm">
        {score.right} of {score.total} right
      </p>
      <p className="text-ink mb-4 text-lg">{item.english}</p>

      <fieldset
        aria-label="Your answer"
        className="border-hairline bg-surface mb-3 flex min-h-14 flex-wrap items-center gap-2 rounded-lg border p-3"
      >
        {answerTiles.map((tile) => (
          <TileButton
            key={tile.id}
            text={tile.text}
            tone="placed"
            onTap={() => returnTile(tile.id)}
          />
        ))}
      </fieldset>

      {!checked && (
        <fieldset aria-label="Available tiles" className="flex flex-wrap gap-2">
          {poolTiles.map((tile) => (
            <TileButton
              key={tile.id}
              text={tile.text}
              tone="pool"
              onTap={() => placeTile(tile.id)}
            />
          ))}
        </fieldset>
      )}

      {checked && !correct && (
        <p className="text-ink-muted mt-3 text-center text-sm">{item.tiles.join(" / ")}</p>
      )}

      {checked && (
        <div className="mt-6">
          <RevealedSentence
            item={item}
            audio={available ? <PlaySoundButton onPlay={play} /> : null}
          />
        </div>
      )}

      <BottomActionBar>
        {checked ? (
          <NextButton onClick={advance} />
        ) : (
          answerOrder.length > 0 && (
            <button
              type="button"
              onClick={check}
              className="bg-ink text-paper focus-visible:ring-accent focus-visible:ring-offset-paper w-full rounded-lg py-3.5 text-base font-medium transition-[opacity,transform] hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.97]"
            >
              Check
            </button>
          )
        )}
      </BottomActionBar>
    </>
  );
}
