import { eq } from "drizzle-orm";
import type { Db } from "../db/connect.ts";
import { at } from "../db/rows.ts";
import { chapters, units } from "../db/schema.ts";
import { curriculum } from "./index.ts";
import type { SeedChapter } from "./types.ts";

type SyncResult = { status: "synced"; renamed: number } | { status: "skipped"; reason: string };

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type ChapterRow = typeof chapters.$inferSelect;
type UnitRow = typeof units.$inferSelect;
type Pair = { row: ChapterRow; index: number; spec: SeedChapter; dbUnits: UnitRow[] };

function pairMismatch({ row, index, spec, dbUnits }: Pair): string | null {
  const where = `chapter ${index + 1}`;
  if (row.order !== index + 1) {
    return `${where}: order values are not 1..n (found ${row.order})`;
  }
  if (dbUnits.length !== spec.units.length) {
    return `${where}: unit count differs — database ${dbUnits.length}, curriculum ${spec.units.length}`;
  }
  const misordered = dbUnits.findIndex((u, j) => u.order !== j + 1);
  if (misordered !== -1) {
    return `${where}: unit order values are not 1..n (found ${at(dbUnits, misordered).order})`;
  }
  return null;
}

function renamePair(tx: Tx, { row, spec, dbUnits }: Pair): number {
  let renamed = 0;
  if (row.title !== spec.title) {
    tx.update(chapters).set({ title: spec.title }).where(eq(chapters.id, row.id)).run();
    renamed++;
  }
  dbUnits.forEach((unit, j) => {
    const wanted = at(spec.units, j).title;
    if (unit.title !== wanted) {
      tx.update(units).set({ title: wanted }).where(eq(units.id, unit.id)).run();
      renamed++;
    }
  });
  return renamed;
}

function sync(tx: Tx): SyncResult {
  const dbChapters = tx.select().from(chapters).orderBy(chapters.order).all();
  if (dbChapters.length === 0) return { status: "skipped", reason: "empty database" };
  if (dbChapters.length !== curriculum.length) {
    return {
      status: "skipped",
      reason: `chapter count differs — database ${dbChapters.length}, curriculum ${curriculum.length}`,
    };
  }

  const pairs: Pair[] = dbChapters.map((row, index) => ({
    row,
    index,
    spec: at(curriculum, index),
    dbUnits: tx.select().from(units).where(eq(units.chapterId, row.id)).orderBy(units.order).all(),
  }));

  for (const pair of pairs) {
    const reason = pairMismatch(pair);
    if (reason !== null) return { status: "skipped", reason };
  }

  const renamed = pairs.reduce((sum, pair) => sum + renamePair(tx, pair), 0);
  return { status: "synced", renamed };
}

export function syncCurriculumTitles(database: Db): SyncResult {
  return database.transaction(sync, { behavior: "immediate" });
}
