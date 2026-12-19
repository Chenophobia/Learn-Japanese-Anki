import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createSession,
  invalidateSession,
  sessionMaxAge,
  validateSession,
} from "../../../src/server/auth/session.ts";
import { first } from "../../../src/server/db/rows.ts";
import { sessions, users } from "../../../src/server/db/schema.ts";
import { createTestDb } from "../../support/test-db.ts";

function setup() {
  const db = createTestDb();
  const user = first(
    db
      .insert(users)
      .values({ username: "yao", passwordHash: "x", createdAt: new Date().toISOString() })
      .returning()
      .all(),
  );
  return { db, user };
}

describe("sessionMaxAge", () => {
  it("is one day without remember-me", () => {
    assert.strictEqual(sessionMaxAge(false), 60 * 60 * 24);
  });

  it("is one year with remember-me", () => {
    assert.strictEqual(sessionMaxAge(true), 60 * 60 * 24 * 365);
  });
});

describe("sessions", () => {
  it("creates a session that validates back to its user", async () => {
    const { db, user } = setup();
    const session = await createSession(db, user.id, false);
    assert.deepStrictEqual(await validateSession(db, session.id), { id: user.id, username: "yao" });
  });

  it("generates unguessable ids", async () => {
    const { db, user } = setup();
    const a = await createSession(db, user.id, false);
    const b = await createSession(db, user.id, false);
    assert.notStrictEqual(a.id, b.id);
    assert.ok(a.id.length >= 32);
  });

  it("rejects an unknown session id", async () => {
    const { db } = setup();
    assert.strictEqual(await validateSession(db, "nope"), null);
  });

  it("rejects and deletes an expired session", async () => {
    const { db, user } = setup();
    const now = new Date("2026-01-01T00:00:00.000Z");
    const session = await createSession(db, user.id, false, now);
    const later = new Date("2026-01-03T00:00:00.000Z");
    assert.strictEqual(await validateSession(db, session.id, later), null);
    assert.strictEqual(db.select().from(sessions).all().length, 0);
  });

  it("honours the remember flag in expiry", async () => {
    const { db, user } = setup();
    const now = new Date("2026-01-01T00:00:00.000Z");
    const remembered = await createSession(db, user.id, true, now);
    const monthsLater = new Date("2026-06-01T00:00:00.000Z");
    assert.notStrictEqual(await validateSession(db, remembered.id, monthsLater), null);
  });

  it("invalidates a session", async () => {
    const { db, user } = setup();
    const session = await createSession(db, user.id, false);
    await invalidateSession(db, session.id);
    assert.strictEqual(await validateSession(db, session.id), null);
  });
});
