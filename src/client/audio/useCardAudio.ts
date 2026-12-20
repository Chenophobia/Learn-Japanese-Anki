import { useEffect, useState } from "react";
import { type AudioManifest, recordingUrl } from "../../shared/card-audio.ts";
import { pause, play, preload } from "./player.ts";

export function useCardAudio(
  manifest: AudioManifest | null,
  text: string | null,
): { available: boolean; play: () => void } {
  const url = manifest && text ? recordingUrl(manifest, text) : null;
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

  return { available, play: () => (available && url ? play(url) : undefined) };
}
