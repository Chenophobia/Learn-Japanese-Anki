import { useEffect, useState } from "react";
import { type AudioManifest, recordingText, recordingUrl } from "../../shared/card-audio.ts";
import type { CardFaces } from "../../shared/cards.ts";
import { pause, play, playWithoutGesture, preload } from "./player.ts";

export type CardAudioItem = CardFaces;

export function useCardAudio(
  manifest: AudioManifest | null,
  item: CardAudioItem | null,
): { available: boolean; play: () => void; playWithoutGesture: () => void } {
  const url = manifest && item ? recordingUrl(manifest, recordingText(item)) : null;
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (!url) {
      setAvailable(false);
      return;
    }
    setAvailable(true);
    const el = preload(url);
    function onError() {
      setAvailable(false);
    }
    el.addEventListener("error", onError);
    return () => {
      el.removeEventListener("error", onError);
      pause();
    };
  }, [url]);

  useEffect(() => {
    function onVisibilityChange() {
      if (document.visibilityState === "hidden") pause();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  return {
    available,
    play: () => (available && url ? play(url) : undefined),
    playWithoutGesture: () => (available && url ? playWithoutGesture(url) : undefined),
  };
}
