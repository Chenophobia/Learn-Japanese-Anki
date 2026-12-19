import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clearedSessionCookieHeader,
  parseCookies,
  sessionCookieHeader,
  themeCookieHeader,
  themeOf,
} from "../../../src/server/http/cookies.ts";

describe("parseCookies", () => {
  it("reads every cookie and decodes values", () => {
    const cookies = parseCookies("session=abc; theme=dark; next=%2Fstats");
    assert.strictEqual(cookies.get("session"), "abc");
    assert.strictEqual(cookies.get("next"), "/stats");
  });

  it("keeps the first of two cookies with one name and survives junk", () => {
    const cookies = parseCookies("a=1; a=2; junk; b=%E0%A4%A");
    assert.strictEqual(cookies.get("a"), "1");
    assert.strictEqual(cookies.get("b"), "%E0%A4%A");
  });

  it("is empty without a header", () => {
    assert.strictEqual(parseCookies(undefined).size, 0);
  });
});

describe("themeOf", () => {
  it("is dark only for an exact dark cookie", () => {
    assert.strictEqual(themeOf(parseCookies("theme=dark")), "dark");
    assert.strictEqual(themeOf(parseCookies("theme=DARK")), "light");
    assert.strictEqual(themeOf(parseCookies("")), "light");
  });
});

function withNodeEnv<T>(value: string | undefined, fn: () => T): T {
  const original = process.env.NODE_ENV;
  if (value === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = value;
  try {
    return fn();
  } finally {
    if (original === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = original;
  }
}

describe("sessionCookieHeader", () => {
  it("sets an http-only, SameSite=Lax cookie with the given lifetime", () => {
    const header = withNodeEnv("test", () => sessionCookieHeader("session", "abc", 86400));
    assert.match(header, /^session=abc; Path=\/; HttpOnly; SameSite=Lax; Max-Age=86400$/);
  });

  it("adds Secure only in production", () => {
    const header = withNodeEnv("production", () => sessionCookieHeader("session", "abc", 86400));
    assert.match(header, /; Secure$/);
  });

  it("encodes the value", () => {
    const header = withNodeEnv("test", () => sessionCookieHeader("session", "a b", 1));
    assert.match(header, /^session=a%20b;/);
  });
});

describe("themeCookieHeader", () => {
  it("is a readable, year-long, SameSite=Lax cookie with no HttpOnly", () => {
    const header = withNodeEnv("test", () => themeCookieHeader("dark"));
    assert.strictEqual(header, "theme=dark; Path=/; SameSite=Lax; Max-Age=31536000");
    assert.doesNotMatch(header, /HttpOnly/);
  });

  it("adds Secure only in production", () => {
    assert.doesNotMatch(
      withNodeEnv("test", () => themeCookieHeader("light")),
      /; Secure$/,
    );
    assert.match(
      withNodeEnv("production", () => themeCookieHeader("light")),
      /; Secure$/,
    );
  });
});

describe("clearedSessionCookieHeader", () => {
  it("expires the cookie immediately", () => {
    const header = withNodeEnv("test", () => clearedSessionCookieHeader("session"));
    assert.match(header, /^session=; Path=\/; HttpOnly; SameSite=Lax; Max-Age=0$/);
  });
});
