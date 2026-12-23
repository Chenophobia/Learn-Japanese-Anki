import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validateCredentials } from "../../../src/server/auth/credentials.ts";

describe("validateCredentials", () => {
  it("accepts a reasonable username and password", () => {
    assert.strictEqual(validateCredentials("pat", "hunter2hunter2"), null);
  });

  it("rejects a username shorter than 3 characters", () => {
    assert.match(String(validateCredentials("ab", "hunter2hunter2")), /username/i);
  });

  it("rejects a username with spaces or symbols", () => {
    assert.match(String(validateCredentials("pat lee", "hunter2hunter2")), /username/i);
    assert.match(String(validateCredentials("pat/lee", "hunter2hunter2")), /username/i);
  });

  it("rejects a password shorter than 8 characters", () => {
    assert.match(String(validateCredentials("pat", "short")), /password/i);
  });

  it("rejects a username longer than 32 characters", () => {
    assert.match(String(validateCredentials("y".repeat(33), "hunter2hunter2")), /username/i);
  });
});
