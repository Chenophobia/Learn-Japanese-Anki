import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import Database from "better-sqlite3";
import { sql } from "drizzle-orm";
import { connect } from "../../../src/server/db/connect.ts";

const dirs: string[] = [];
const connections: Database.Database[] = [];

function tempDb() {
  const dir = mkdtempSync(join(tmpdir(), "connect-test-"));
  dirs.push(dir);
  const file = join(dir, "app.db");
  const db = connect(file);
  connections.push(db.$client);
  return { db, file };
}

afterEach(() => {
  for (const connection of connections.splice(0)) connection.close();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("connect", () => {
  it("does not use WAL, whose -shm index is unreliable on the production bind mount", () => {
    const { file } = tempDb();

    const probe = new Database(file, { readonly: true });
    const mode = probe.pragma("journal_mode", { simple: true });
    probe.close();

    assert.strictEqual(mode, "delete");
  });

  it("leaves no -wal/-shm sidecar files that a second process could unlink", () => {
    const { db, file } = tempDb();

    db.run(sql`create table probe (id integer primary key)`);
    db.run(sql`insert into probe values (1)`);

    assert.strictEqual(existsSync(`${file}-wal`), false);
    assert.strictEqual(existsSync(`${file}-shm`), false);
  });

  it("persists committed writes to app.db itself, so a restart cannot lose them", () => {
    const { db, file } = tempDb();
    db.run(sql`create table probe (id integer primary key)`);
    db.run(sql`insert into probe values (42)`);

    assert.deepStrictEqual(readdirSync(join(file, "..")), ["app.db"]);
    const reopened = new Database(file, { readonly: true });
    const row = reopened.prepare("select id from probe").get();
    reopened.close();

    assert.deepStrictEqual(row, { id: 42 });
  });
});
