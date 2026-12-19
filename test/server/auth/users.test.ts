import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { insertUser, setPasswordHash, usernameTaken } from "../../../src/server/auth/users.ts";
import { users } from "../../../src/server/db/schema.ts";
import { createTestDb } from "../../support/test-db.ts";

function storedHash(db: ReturnType<typeof createTestDb>, username: string): string | undefined {
  return db
    .select({ h: users.passwordHash })
    .from(users)
    .where(eq(users.username, username))
    .all()[0]?.h;
}

describe("usernameTaken", () => {
  it("is false for an unused username", () => {
    const db = createTestDb();
    assert.strictEqual(usernameTaken(db, "yao"), false);
  });

  it("is true once the username exists", () => {
    const db = createTestDb();
    insertUser(db, "yao", "hash", new Date().toISOString());
    assert.strictEqual(usernameTaken(db, "yao"), true);
  });
});

describe("insertUser", () => {
  it("inserts a new user and returns its id and username", () => {
    const db = createTestDb();
    const user = insertUser(db, "yao", "hash", new Date().toISOString());
    assert.notStrictEqual(user, null);
    assert.strictEqual(user?.username, "yao");
    assert.strictEqual(typeof user?.id, "number");
  });

  it("returns null instead of throwing on a duplicate username (uniqueness race)", () => {
    const db = createTestDb();
    const first = insertUser(db, "yao", "hash-a", new Date().toISOString());
    assert.notStrictEqual(first, null);

    const second = insertUser(db, "yao", "hash-b", new Date().toISOString());
    assert.strictEqual(second, null);
  });

  it("leaves the existing password untouched when it refuses a duplicate", () => {
    const db = createTestDb();
    insertUser(db, "yao", "real-hash", new Date().toISOString());

    insertUser(db, "yao", "throwaway-hash", new Date().toISOString());

    assert.strictEqual(storedHash(db, "yao"), "real-hash");
  });
});

describe("setPasswordHash", () => {
  it("replaces the hash of an existing user", () => {
    const db = createTestDb();
    insertUser(db, "yao", "old-hash", new Date().toISOString());

    assert.strictEqual(setPasswordHash(db, "yao", "new-hash"), true);
    assert.strictEqual(storedHash(db, "yao"), "new-hash");
  });

  it("reports failure for an unknown username instead of silently doing nothing", () => {
    const db = createTestDb();
    assert.strictEqual(setPasswordHash(db, "nobody", "new-hash"), false);
  });

  it("changes only the named user", () => {
    const db = createTestDb();
    insertUser(db, "yao", "yao-hash", new Date().toISOString());
    insertUser(db, "other", "other-hash", new Date().toISOString());

    setPasswordHash(db, "yao", "new-hash");

    assert.strictEqual(storedHash(db, "other"), "other-hash");
  });
});
