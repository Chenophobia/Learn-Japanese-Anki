import { useEffect, useState } from "react";
import { type AudioManifest, audioManifestSchema } from "../../shared/card-audio.ts";
import { readJson } from "../shell/readJson.ts";

const EMPTY_MANIFEST: AudioManifest = { voice: "", recordings: {} };

let cached: Promise<AudioManifest> | null = null;

function fetchAudioManifest(): Promise<AudioManifest> {
  if (!cached) {
    cached = fetch("/audio/manifest.json")
      .then((res) => (res.ok ? readJson(res, audioManifestSchema) : EMPTY_MANIFEST))
      .catch(() => EMPTY_MANIFEST);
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
