import type { ReactNode } from "react";
import type { CardFaces } from "../../shared/cards.ts";
import { toRomaji } from "../../shared/romaji.ts";
import { ReadingLine } from "./ReadingLine.tsx";

const FACE =
  "col-start-1 row-start-1 flex min-h-11 flex-col items-center gap-6 " +
  "[justify-content:safe_center] short:gap-2 overflow-y-auto rounded-2xl border border-hairline " +
  "bg-surface p-[clamp(0.5rem,2.5dvh,2.5rem)] compact:p-2 text-center " +
  "[backface-visibility:hidden] [-webkit-backface-visibility:hidden]";

export function FrontFace({ faces }: { faces: CardFaces }) {
  switch (faces.unitKind) {
    case "kana":
    case "kanji":
      return (
        <div
          className="text-ink text-8xl leading-none"
          style={{ fontSize: "clamp(2.25rem,12dvh,7rem)" }}
        >
          {faces.front.char}
        </div>
      );
    case "vocab":
      return (
        <div
          className="text-ink max-w-full text-5xl leading-tight break-words"
          style={{ fontSize: "clamp(1.75rem,6dvh,3.5rem)" }}
        >
          {faces.front.word}
        </div>
      );
    case "grammar":
      return (
        <div
          className="text-ink max-w-md text-3xl leading-snug break-words"
          style={{ fontSize: "clamp(1.375rem,4dvh,2.25rem)" }}
        >
          {faces.front.pattern}
        </div>
      );
    default: {
      const _exhaustive: never = faces;
      return _exhaustive;
    }
  }
}

function ReadingWithRomaji({ reading, audio }: { reading: string; audio: ReactNode }) {
  return (
    <>
      <ReadingLine audio={audio}>
        <p className="text-ink-muted text-lg" style={{ fontSize: "clamp(0.875rem,3dvh,1.125rem)" }}>
          {reading}
        </p>
      </ReadingLine>
      <p className="text-ink-muted text-sm break-words" lang="ja-Latn">
        {toRomaji(reading)}
      </p>
    </>
  );
}

export function BackFace({ faces, audio }: { faces: CardFaces; audio: ReactNode }) {
  switch (faces.unitKind) {
    case "kana":
      return (
        <>
          <ReadingLine audio={audio}>
            <p
              className="text-ink text-2xl font-semibold"
              style={{ fontSize: "clamp(1rem,3.5dvh,1.5rem)" }}
            >
              {faces.back.romaji}
            </p>
          </ReadingLine>
          <p data-card-overflow className="text-ink-muted text-sm break-words">
            {faces.back.mnemonic}
          </p>
        </>
      );
    case "kanji":
      return (
        <>
          <p
            className="text-ink text-2xl font-semibold"
            style={{ fontSize: "clamp(1rem,3.5dvh,1.5rem)" }}
          >
            {faces.back.meaning}
          </p>
          <ReadingWithRomaji reading={faces.back.reading} audio={audio} />
          <p data-card-overflow className="text-ink-muted text-sm break-words">
            {faces.back.example_word}
          </p>
        </>
      );
    case "vocab":
      return (
        <>
          <ReadingWithRomaji reading={faces.back.reading} audio={audio} />
          <p
            className="text-ink text-2xl font-semibold"
            style={{ fontSize: "clamp(1rem,3.5dvh,1.5rem)" }}
          >
            {faces.back.meaning}
          </p>
          <p data-card-overflow className="text-ink-muted text-sm break-words">
            {faces.back.example_sentence}
          </p>
        </>
      );
    case "grammar":
      return (
        <>
          <ReadingLine audio={audio}>
            <p
              className="text-ink text-2xl font-semibold"
              style={{ fontSize: "clamp(1rem,3.5dvh,1.5rem)" }}
            >
              {faces.back.meaning}
            </p>
          </ReadingLine>
          <p data-card-overflow className="text-ink-muted text-sm break-words">
            {faces.back.example}
          </p>
        </>
      );
    default: {
      const _exhaustive: never = faces;
      return _exhaustive;
    }
  }
}

export function StudyCard({
  faces,
  revealed,
  onReveal,
  audio,
  extraBack,
}: {
  faces: CardFaces;
  revealed: boolean;
  onReveal: () => void;
  audio: ReactNode;
  extraBack?: ReactNode;
}) {
  return (
    <div className="grid h-full grid-rows-1 [perspective:1200px]">
      <div
        className={`grid min-h-0 grid-rows-1 transition-transform duration-300 ease-out [transform-style:preserve-3d] ${
          revealed ? "[transform:rotateY(180deg)]" : ""
        }`}
      >
        <button
          type="button"
          tabIndex={-1}
          className={`${FACE} cursor-pointer`}
          inert={revealed}
          aria-hidden={revealed}
          onClick={onReveal}
        >
          <FrontFace faces={faces} />
        </button>
        <div
          className={`${FACE} [transform:rotateY(180deg)]`}
          inert={!revealed}
          aria-hidden={!revealed}
        >
          <div className="compact:space-y-0 max-w-md space-y-2">
            <BackFace faces={faces} audio={audio} />
            {extraBack}
          </div>
        </div>
      </div>
    </div>
  );
}
