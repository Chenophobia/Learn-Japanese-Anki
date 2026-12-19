import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { routeForSession } from "../../../src/server/auth/guard.ts";

describe("routeForSession", () => {
  it("sends an anonymous visitor to /login with the path as next", () => {
    assert.strictEqual(routeForSession("/", "", false), "/login?next=%2F");
  });

  it("preserves the query string in next", () => {
    assert.strictEqual(
      routeForSession("/stats", "?range=30", false),
      `/login?next=${encodeURIComponent("/stats?range=30")}`,
    );
  });

  it("lets an anonymous visitor reach /login", () => {
    assert.strictEqual(routeForSession("/login", "", false), null);
  });

  it("lets a signed-in visitor reach any other page", () => {
    assert.strictEqual(routeForSession("/stats", "?range=30", true), null);
  });

  it("bounces a signed-in visitor away from /login", () => {
    assert.strictEqual(routeForSession("/login", "", true), "/");
  });
});
