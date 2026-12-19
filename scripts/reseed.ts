import { sql } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { db } from "../src/server/db/index.ts";
import { cards, chapters, reviewLogs, units, userCards } from "../src/server/db/schema.ts";
import { seedIfEmpty } from "../src/server/seed/run.ts";

function count(table: SQLiteTable): number {
  const [row] = db.select({ n: sql<number>`count(*)` }).from(table).all();
  return row?.n ?? 0;
}

function main() {
  const progress = count(userCards);
  const logs = count(reviewLogs);

  console.log(
    `About to destroy: ${count(chapters)} chapters, ${count(units)} units, ` +
      `${count(cards)} cards, ${progress} card-progress rows, ${logs} review logs.`,
  );

  if (process.env.RESEED_CONFIRM !== "yes") {
    console.error(
      "\nRefusing to run. This permanently destroys all study progress —\n" +
        "card scheduling state, streaks, and review history for every user.\n" +
        "Accounts and sessions are not affected.\n\n" +
        "Re-run with RESEED_CONFIRM=yes to proceed.",
    );
    process.exit(1);
  }

  db.transaction((tx) => {
    tx.delete(reviewLogs).run();
    tx.delete(userCards).run();
    tx.delete(cards).run();
    tx.delete(units).run();
    tx.delete(chapters).run();
  });

  seedIfEmpty(db);

  console.log(
    `Reseeded: ${count(chapters)} chapters, ${count(units)} units, ${count(cards)} cards.`,
  );
  process.exit(0);
}

main();
