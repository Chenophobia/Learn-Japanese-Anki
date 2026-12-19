import { z } from "zod/mini";
import type { CardFaces } from "./cards.ts";

export const audioManifestSchema = z.object({
  voice: z.string(),
  recordings: z.record(z.string(), z.string()),
});
export type AudioManifest = z.infer<typeof audioManifestSchema>;

function japaneseOnly(text: string): string {
  const parenIndex = text.indexOf("(");
  return (parenIndex === -1 ? text : text.slice(0, parenIndex)).trim();
}

export function recordingText(faces: CardFaces): string {
  switch (faces.unitKind) {
    case "kana":
      return faces.front.char;
    case "vocab":
      return faces.front.word;
    case "kanji":
      return japaneseOnly(faces.back.example_word);
    case "grammar":
      return japaneseOnly(faces.back.example);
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
