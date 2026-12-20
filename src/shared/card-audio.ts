import { z } from "zod/mini";
import type { CardFaces } from "./cards.ts";
import { splitExample } from "./example-text.ts";

export const audioManifestSchema = z.object({
  voice: z.string(),
  recordings: z.record(z.string(), z.string()),
});
export type AudioManifest = z.infer<typeof audioManifestSchema>;

export function recordingText(faces: CardFaces): string {
  switch (faces.unitKind) {
    case "kana":
      return faces.front.char;
    case "vocab":
      return faces.front.word;
    case "kanji":
      return splitExample(faces.back.example_word).japanese;
    case "grammar":
      return splitExample(faces.back.example).japanese;
    default: {
      const _exhaustive: never = faces;
      return _exhaustive;
    }
  }
}

export function recordingUrl(manifest: AudioManifest, text: string): string | null {
  const file = manifest.recordings[text];
  return file ? `/audio/${file}` : null;
}
