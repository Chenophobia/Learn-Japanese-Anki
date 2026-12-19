import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hashPassword, verifyPassword } from "../../../src/server/auth/password.ts";

describe("password hashing", () => {
  it("produces a verifiable hash", async () => {
    const hash = await hashPassword("correct horse battery");
    assert.strictEqual(await verifyPassword(hash, "correct horse battery"), true);
  });

  it("rejects the wrong password", async () => {
    const hash = await hashPassword("correct horse battery");
    assert.strictEqual(await verifyPassword(hash, "wrong horse battery"), false);
  });

  it("salts — the same password hashes differently each time", async () => {
    assert.notStrictEqual(await hashPassword("same"), await hashPassword("same"));
  });

  it("returns false rather than throwing on a malformed hash", async () => {
    assert.strictEqual(await verifyPassword("not-a-hash", "anything"), false);
  });
});
