import { writeFile } from "node:fs/promises";
import type { UnitKind } from "../../src/shared/cards.ts";

export type ReviewRow = {
  kind: UnitKind;
  text: string;
  engineSaid: string;
  note: "ok" | "override" | "fallback";
};

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export async function writeReviewSheet(path: string, rows: ReviewRow[]): Promise<void> {
  const header = "kind,text,engineSaid,note";
  const lines = rows.map((row) =>
    [row.kind, row.text, row.engineSaid, row.note].map(csvCell).join(","),
  );
  await writeFile(path, `${[header, ...lines].join("\n")}\n`, "utf8");
}
