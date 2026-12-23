import { useEffect, useState } from "react";
import { type AudioManifest, audioManifestSchema } from "../../shared/card-audio.ts";
import { ANSWER_LIMIT_MS, readJson } from "../shell/readJson.ts";

const EMPTY_MANIFEST: AudioManifest = { voice: "", recordings: {} };

let cached: Promise<AudioManifest> | null = null;

function fetchAudioManifest(): Promise<AudioManifest> {
  if (!cached) {
    cached = fetch("/audio/manifest.json", { signal: AbortSignal.timeout(ANSWER_LIMIT_MS) })
      .then((res) => (res.ok ? readJson(res, audioManifestSchema) : EMPTY_MANIFEST))
      .catch(() => {
        cached = null;
        return EMPTY_MANIFEST;
      });
  }
  return cached;
}

export function useAudioManifest(): AudioManifest | null {
  const [manifest, setManifest] = useState<AudioManifest | null>(null);
  useEffect(() => {
    void fetchAudioManifest().then(setManifest);
  }, []);
  return manifest;
}
