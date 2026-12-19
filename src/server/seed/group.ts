import type { ChapterKind, SeedChapter, SeedUnit } from "./types.ts";

export type ChapterSpec = {
  title: string;
  kind: ChapterKind;

  unitTitles: string[];
};

export function groupIntoChapters(pool: SeedUnit[], specs: ChapterSpec[]): SeedChapter[] {
  const byTitle = new Map(pool.map((u) => [u.title, u]));
  if (byTitle.size !== pool.length) {
    throw new Error("groupIntoChapters: duplicate unit titles in pool — titles are the key");
  }

  const used = new Set<string>();
  const chapters = specs.map((spec) => ({
    title: spec.title,
    kind: spec.kind,
    units: spec.unitTitles.map((title) => {
      const found = byTitle.get(title);
      if (!found) throw new Error(`groupIntoChapters: no unit titled "${title}"`);
      if (used.has(title)) throw new Error(`groupIntoChapters: unit "${title}" used twice`);
      used.add(title);
      return found;
    }),
  }));

  const orphans = pool.filter((u) => !used.has(u.title)).map((u) => u.title);
  if (orphans.length > 0) {
    throw new Error(`groupIntoChapters: units left out of every chapter: ${orphans.join(", ")}`);
  }

  return chapters;
}
