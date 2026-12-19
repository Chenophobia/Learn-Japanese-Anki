import { createHash } from "node:crypto";

export function fileNameFor(
  text: string,
  speaker: number,
  speedScale: number,
  prePhonemeLength: number,
): string {
  const key = JSON.stringify({ text, speaker, speedScale, prePhonemeLength });
  const hex = createHash("sha256").update(key).digest("hex").slice(0, 16);
  return `${hex}.m4a`;
}
