import { type ReactNode, useEffect, useRef, useState } from "react";
import type { CardFaces } from "../../shared/cards.ts";
import { motionDuration } from "../../shared/motion.ts";
import {
  advanceSlides,
  clearOutgoing,
  initSlides,
  type SlidePhase,
  settleEnter,
  slidesOf,
  syncRevealed,
} from "./card-slides.ts";
import { StudyCard } from "./StudyCard.tsx";

type CardStackItem = CardFaces & { cardId: number };

function noop() {}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function useCardSlides<Item extends CardStackItem>(item: Item, revealed: boolean) {
  const [state, setState] = useState(() => initSlides(item, revealed));
  const timers = useRef<number[]>([]);

  useEffect(() => {
    setState((prev) => {
      if (item.cardId === prev.current.cardId) return advanceSlides(prev, item, false);

      for (const timer of timers.current) window.clearTimeout(timer);
      timers.current = [];

      const duration = motionDuration(200, prefersReducedMotion());
      const next = advanceSlides(prev, item, duration === 0);

      if (duration > 0) {
        timers.current.push(
          window.setTimeout(() => setState((cur) => settleEnter(cur)), duration),
          window.setTimeout(() => setState((cur) => clearOutgoing(cur)), duration * 2),
        );
      }
      return next;
    });
  }, [item]);

  useEffect(() => {
    setState((prev) => syncRevealed(prev, item.cardId, revealed));
  }, [revealed, item.cardId]);

  useEffect(
    () => () => {
      for (const timer of timers.current) window.clearTimeout(timer);
    },
    [],
  );

  return slidesOf(state);
}

function slideTransform(phase: SlidePhase): string {
  if (phase === "leave") return "translateX(-24px)";
  if (phase === "enter") return "translateX(24px)";
  return "translateX(0)";
}

export function CardStack<Item extends CardStackItem>({
  item,
  revealed,
  onReveal,
  audio,
  extraBack,
}: {
  item: Item;
  revealed: boolean;
  onReveal: () => void;
  audio: ReactNode;
  extraBack?: ReactNode;
}) {
  const slides = useCardSlides(item, revealed);
  const duration = motionDuration(200, prefersReducedMotion());

  return (
    <div className="grid min-h-0 flex-1 grid-rows-1">
      {slides.map((slide) => (
        <div
          key={slide.cardId}
          className="col-start-1 row-start-1 min-h-0 transition-[transform,opacity] ease-out"
          style={{
            transitionDuration: `${duration}ms`,
            transitionDelay: slide.phase === "enter" ? `${duration}ms` : "0ms",
            transform: slideTransform(slide.phase),
            opacity: slide.phase === "idle" ? 1 : 0,
            zIndex: slide.phase === "leave" ? 0 : 1,
          }}
        >
          <StudyCard
            faces={slide.item}
            revealed={slide.revealed}
            onReveal={slide.cardId === item.cardId ? onReveal : noop}
            audio={slide.cardId === item.cardId ? audio : null}
            extraBack={slide.cardId === item.cardId ? extraBack : null}
          />
        </div>
      ))}
    </div>
  );
}
