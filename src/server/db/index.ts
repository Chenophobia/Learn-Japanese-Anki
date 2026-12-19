import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { seedIfEmpty } from "../seed/run.ts";
import { syncCurriculumTitles } from "../seed/sync-titles.ts";
import { connect, type Db } from "./connect.ts";

function open(): Db {
  const dir = process.env.DATA_DIR ?? "./data";
  mkdirSync(dir, { recursive: true });
  const database = connect(join(dir, "app.db"));
  seedIfEmpty(database);

  const sync = syncCurriculumTitles(database);
  if (sync.status === "skipped" && sync.reason !== "empty database") {
    console.warn(
      `[curriculum] titles not synced — ${sync.reason}. ` +
        "The database shape differs from the curriculum; run `npm run reseed` " +
        "(destroys all study progress) to rebuild it.",
    );
  } else if (sync.status === "synced" && sync.renamed > 0) {
    console.log(`[curriculum] renamed ${sync.renamed} chapter/unit titles`);
  }

  return database;
}

export const db: Db = open();
