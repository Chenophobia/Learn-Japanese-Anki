import { useCallback, useEffect, useState } from "react";
import { isActivatableTarget, isEditableTarget, isModifiedOrRepeat } from "./keyboard.ts";

export function useCardReveal(
  resetKey: unknown,
  options: {
    active: boolean;
    autoPlaySound: boolean;
    play: () => void;
    onAfterReveal?: (event: KeyboardEvent) => void;
  },
): { revealed: boolean; reveal: () => void } {
  const [revealed, setRevealed] = useState(false);
  const { active, autoPlaySound, play, onAfterReveal } = options;

  const [shownKey, setShownKey] = useState(resetKey);
  if (shownKey !== resetKey) {
    setShownKey(resetKey);
    setRevealed(false);
  }

  const reveal = useCallback(() => {
    setRevealed(true);
    if (autoPlaySound) play();
  }, [autoPlaySound, play]);

  useEffect(() => {
    function onKeydown(event: KeyboardEvent) {
      if (!active || isModifiedOrRepeat(event) || isEditableTarget(event.target)) return;
      if (revealed) handleAfterReveal(event, play, onAfterReveal);
      else handleBeforeReveal(event, reveal);
    }

    window.addEventListener("keydown", onKeydown);
    return () => window.removeEventListener("keydown", onKeydown);
  }, [active, revealed, reveal, play, onAfterReveal]);

  return { revealed, reveal };
}

function handleBeforeReveal(event: KeyboardEvent, reveal: () => void): void {
  if (event.key !== " " || isActivatableTarget(event.target)) return;
  event.preventDefault();
  reveal();
}

function handleAfterReveal(
  event: KeyboardEvent,
  play: () => void,
  onAfterReveal: ((event: KeyboardEvent) => void) | undefined,
): void {
  if (event.key.toLowerCase() === "r") {
    event.preventDefault();
    play();
    return;
  }
  onAfterReveal?.(event);
}
