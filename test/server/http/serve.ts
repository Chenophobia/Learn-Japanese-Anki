import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../../../src/server/db/connect.ts";
import { handle } from "../../../src/server/http/app.ts";
import { createNumbers } from "../../../src/server/numbers.ts";
import { createTestDb } from "../../support/test-db.ts";

export const INDEX =
  '<html class="__THEME_CLASS__"><meta name="theme-color" content="__THEME_COLOR__"><div id="root"></div></html>';

export const AUDIO_FIXTURE_BYTES = Buffer.from("fake m4a bytes");

export function clientFixture(): string {
  const dir = mkdtempSync(join(tmpdir(), "client-"));
  mkdirSync(join(dir, "assets"));
  mkdirSync(join(dir, "audio"));
  writeFileSync(join(dir, "index.html"), INDEX);
  writeFileSync(join(dir, "assets", "app-abc.js"), "console.log(1)");
  writeFileSync(join(dir, "site.webmanifest"), "{}");
  writeFileSync(
    join(dir, "audio", "manifest.json"),
    JSON.stringify({ voice: "Zundamon", recordings: { あ: "abc123.m4a" } }),
  );
  writeFileSync(join(dir, "audio", "abc123.m4a"), AUDIO_FIXTURE_BYTES);
  return dir;
}

export function portOf(server: Server): number {
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("server has no port");
  return address.port;
}

export async function serve(
  clientDir: string,
  db: Db = createTestDb(),
): Promise<{ base: string; server: Server; db: Db }> {
  const numbers = createNumbers("test");
  const server = createServer((req, res) => {
    void handle({ clientDir, db, numbers }, req, res);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { base: `http://127.0.0.1:${portOf(server)}`, server, db };
}
