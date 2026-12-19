import type { SeedChapter } from "../../src/server/seed/types.ts";
import { recordingText } from "../../src/shared/card-audio.ts";
import { cardFacesSchema, type UnitKind } from "../../src/shared/cards.ts";

export type CardText = { kind: UnitKind; text: string; reading: string | null };

export function collectCardTexts(chapters: SeedChapter[]): CardText[] {
  const pairs = chapters.flatMap((chapter) =>
    chapter.units.flatMap((unit) => unit.cards.map((card) => ({ unit, card }))),
  );
  const seen = new Set<string>();
  const out: CardText[] = [];
  for (const { unit, card } of pairs) {
    const faces = cardFacesSchema.parse({
      unitKind: unit.kind,
      front: card.front,
      back: card.back,
    });
    const text = recordingText(faces);
    if (seen.has(text)) continue;
    seen.add(text);
    const reading = faces.unitKind === "vocab" ? faces.back.reading : null;
    out.push({ kind: faces.unitKind, text, reading });
  }
  return out;
}
