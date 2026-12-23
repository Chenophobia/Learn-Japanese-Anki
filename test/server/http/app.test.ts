import assert from "node:assert/strict";
import type { Server } from "node:http";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { createSession, SESSION_COOKIE, sessionMaxAge } from "../../../src/server/auth/session.ts";
import type { Db } from "../../../src/server/db/connect.ts";
import { first } from "../../../src/server/db/rows.ts";
import {
  cards,
  chapters,
  reviewLogs,
  sessions,
  units,
  userCards,
  users,
} from "../../../src/server/db/schema.ts";
import { recordReview } from "../../../src/server/queue.ts";
import { Rating } from "../../../src/server/scheduler.ts";
import { AUDIO_FIXTURE_BYTES, clientFixture, serve } from "./serve.ts";

let base = "";
let server: Server;
let db: Db;

before(async () => {
  ({ base, server, db } = await serve(clientFixture()));
});

after(() => {
  server.close();
});

function sessionCookie(value: string): string {
  return `${SESSION_COOKIE}=${value}`;
}

async function seedUser(username: string, password: string) {
  const user = first(
    db
      .insert(users)
      .values({
        username,
        passwordHash: await hashPassword(password),
        createdAt: new Date().toISOString(),
      })
      .returning()
      .all(),
  );
  return user;
}

async function signIn(username: string, password: string, remember = false) {
  const res = await fetch(`${base}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ username, password, remember }),
  });
  return res;
}

describe("app shell", () => {
  it("serves the page in the light theme by default, never cached", async () => {
    const res = await fetch(`${base}/`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("cache-control"), "no-store");
    const html = await res.text();
    assert.match(html, /class=""/);
    assert.match(html, /content="#f6f7f8"/);
  });

  it("paints the dark theme from the cookie before any script runs", async () => {
    const html = await (await fetch(`${base}/stats`, { headers: { cookie: "theme=dark" } })).text();
    assert.match(html, /class="dark"/);
    assert.match(html, /content="#14171c"/);
  });

  it("serves hashed assets as immutable and other files as revalidated", async () => {
    const asset = await fetch(`${base}/assets/app-abc.js`);
    assert.strictEqual(asset.headers.get("cache-control"), "public, max-age=31536000, immutable");
    assert.match(String(asset.headers.get("content-type")), /javascript/);
    const manifest = await fetch(`${base}/site.webmanifest`);
    assert.strictEqual(manifest.headers.get("cache-control"), "no-cache");
  });

  it("never serves a file outside the client folder", async () => {
    const res = await fetch(`${base}/%2e%2e/%2e%2e/etc/passwd`);
    assert.match(await res.text(), /id="root"/);
  });

  it("refuses methods it does not handle", async () => {
    const res = await fetch(`${base}/`, { method: "DELETE" });
    assert.strictEqual(res.status, 404);
  });
});

describe("card recordings under /audio/", () => {
  it("serves a recording with an audio content type and an immutable cache header", async () => {
    const res = await fetch(`${base}/audio/abc123.m4a`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("content-type"), "audio/mp4");
    assert.strictEqual(res.headers.get("cache-control"), "public, max-age=31536000, immutable");
    assert.deepStrictEqual(Buffer.from(await res.arrayBuffer()), AUDIO_FIXTURE_BYTES);
  });

  it("answers a range request with 206 and a Content-Range header", async () => {
    const res = await fetch(`${base}/audio/abc123.m4a`, { headers: { range: "bytes=0-1" } });
    assert.strictEqual(res.status, 206);
    assert.strictEqual(res.headers.get("content-range"), `bytes 0-1/${AUDIO_FIXTURE_BYTES.length}`);
    assert.deepStrictEqual(
      Buffer.from(await res.arrayBuffer()),
      AUDIO_FIXTURE_BYTES.subarray(0, 2),
    );
  });

  it("404s for a recording that does not exist", async () => {
    const res = await fetch(`${base}/audio/missing.m4a`);
    assert.strictEqual(res.status, 404);
  });

  it("serves the manifest with the voice name and the text-to-file map", async () => {
    const res = await fetch(`${base}/audio/manifest.json`);
    assert.deepStrictEqual(await res.json(), {
      voice: "Zundamon",
      recordings: { あ: "abc123.m4a" },
    });
  });
});

describe("the auth guard", () => {
  it("sends an anonymous visitor to /login with the path and query as next", async () => {
    const res = await fetch(`${base}/stats?range=30`, { redirect: "manual" });
    assert.strictEqual(res.status, 303);
    assert.strictEqual(res.headers.get("location"), "/login?next=%2Fstats%3Frange%3D30");
  });

  it("lets an anonymous visitor reach /login", async () => {
    const res = await fetch(`${base}/login`, { redirect: "manual" });
    assert.strictEqual(res.status, 200);
  });

  it("lets a signed-in visitor reach any other page", async () => {
    const user = await seedUser("guard-ok", "pw-123456");
    const session = await createSession(db, user.id, false);
    const res = await fetch(`${base}/stats`, {
      headers: { cookie: sessionCookie(session.id) },
      redirect: "manual",
    });
    assert.strictEqual(res.status, 200);
  });

  it("bounces a signed-in visitor away from /login", async () => {
    const user = await seedUser("guard-bounce", "pw-123456");
    const session = await createSession(db, user.id, false);
    const res = await fetch(`${base}/login`, {
      headers: { cookie: sessionCookie(session.id) },
      redirect: "manual",
    });
    assert.strictEqual(res.status, 303);
    assert.strictEqual(res.headers.get("location"), "/");
  });

  it("treats a made-up session cookie as signed out and clears it", async () => {
    const res = await fetch(`${base}/`, {
      headers: { cookie: sessionCookie("totally-made-up") },
      redirect: "manual",
    });
    assert.strictEqual(res.status, 303);
    assert.strictEqual(res.headers.get("location"), "/login?next=%2F");
    assert.match(String(res.headers.get("set-cookie")), /session=; .*Max-Age=0/);
  });
});

describe("an address under /api/ that the app does not have", () => {
  const unknown = ["/api/talk/config", "/api/", "/api/login"];

  async function assertNotFound(path: string, cookie: string) {
    const res = await fetch(`${base}${path}`, { headers: { cookie }, redirect: "manual" });
    assert.strictEqual(res.status, 404, path);
    assert.match(String(res.headers.get("content-type")), /application\/json/, path);
    assert.deepStrictEqual(await res.json(), { error: "Not found" }, path);
  }

  it("answers 404 to a signed-out visitor, not a redirect to the login page", async () => {
    for (const path of unknown) await assertNotFound(path, "");
  });

  it("answers 404 to a signed-in visitor, not the app's page", async () => {
    const user = await seedUser("api-404", "pw-123456");
    const session = await createSession(db, user.id, false);
    for (const path of unknown) await assertNotFound(path, sessionCookie(session.id));
  });
});

describe("POST /api/login", () => {
  it("rejects a wrong password but preserves the typed username", async () => {
    await seedUser("login-wrong-pw", "right-password");
    const res = await signIn("login-wrong-pw", "wrong");
    assert.strictEqual(res.status, 400);
    assert.deepStrictEqual(await res.json(), {
      error: "Incorrect username or password.",
      username: "login-wrong-pw",
    });
  });

  it("rejects an unknown username the same way", async () => {
    const res = await signIn("login-nobody", "whatever");
    assert.strictEqual(res.status, 400);
  });

  it("creates a session and sets the cookie on success", async () => {
    await seedUser("login-ok", "right-password");
    const res = await signIn("login-ok", "right-password");
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { redirectTo: "/" });
    const setCookie = String(res.headers.get("set-cookie"));
    assert.match(setCookie, /^session=/);
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Lax/);
    assert.match(setCookie, new RegExp(`Max-Age=${sessionMaxAge(false)}\\b`));
  });

  it("extends the session lifetime when remember-me is checked", async () => {
    await seedUser("login-remember", "right-password");
    const res = await signIn("login-remember", "right-password", true);
    const setCookie = String(res.headers.get("set-cookie"));
    assert.match(setCookie, new RegExp(`Max-Age=${sessionMaxAge(true)}\\b`));
  });

  it("honors a same-origin next target", async () => {
    await seedUser("login-next", "right-password");
    const res = await fetch(`${base}/api/login?next=${encodeURIComponent("/stats?range=30")}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base },
      body: JSON.stringify({ username: "login-next", password: "right-password", remember: false }),
    });
    assert.deepStrictEqual(await res.json(), { redirectTo: "/stats?range=30" });
  });

  it("falls back to / for an off-site next target", async () => {
    await seedUser("login-offsite", "right-password");
    const res = await fetch(
      `${base}/api/login?next=${encodeURIComponent("https://evil.example")}`,
      {
        method: "POST",
        headers: { "content-type": "application/json", origin: base },
        body: JSON.stringify({
          username: "login-offsite",
          password: "right-password",
          remember: false,
        }),
      },
    );
    assert.deepStrictEqual(await res.json(), { redirectTo: "/" });
  });

  it("refuses a request from another origin and creates no session", async () => {
    const user = await seedUser("login-cross-origin", "right-password");
    const res = await fetch(`${base}/api/login`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({
        username: "login-cross-origin",
        password: "right-password",
        remember: false,
      }),
    });
    assert.strictEqual(res.status, 403);
    const rows = db.select().from(sessions).where(eq(sessions.userId, user.id)).all();
    assert.strictEqual(rows.length, 0);
  });
});

describe("POST /api/theme", () => {
  async function setTheme(body: unknown, origin = base) {
    return fetch(`${base}/api/theme`, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify(body),
    });
  }

  it("stores the dark theme in a readable, year-long, SameSite=Lax cookie", async () => {
    const res = await setTheme({ theme: "dark" });
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { theme: "dark" });
    const setCookie = String(res.headers.get("set-cookie"));
    assert.match(setCookie, /^theme=dark;/);
    assert.match(setCookie, /SameSite=Lax/);
    assert.match(setCookie, /Max-Age=31536000\b/);
    assert.doesNotMatch(setCookie, /HttpOnly/);
  });

  it("coerces a missing or unknown theme to light", async () => {
    assert.deepStrictEqual(await (await setTheme({})).json(), { theme: "light" });
    assert.deepStrictEqual(await (await setTheme({ theme: "chartreuse" })).json(), {
      theme: "light",
    });
    const res = await setTheme({ theme: "light" });
    assert.match(String(res.headers.get("set-cookie")), /^theme=light;/);
  });

  it("refuses a request from another origin", async () => {
    const res = await setTheme({ theme: "dark" }, "https://evil.example");
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.headers.get("set-cookie"), null);
  });
});

describe("GET /api/map", () => {
  it("refuses an anonymous visitor", async () => {
    const res = await fetch(`${base}/api/map`);
    assert.strictEqual(res.status, 401);
    assert.deepStrictEqual(await res.json(), { error: "Unauthorized" });
  });

  it("reports chapter progress and queue counts for the signed-in user, never cached", async () => {
    const user = await seedUser("map-ok", "pw-123456");
    const session = await createSession(db, user.id, false);
    const ch = first(
      db.insert(chapters).values({ order: 1, title: "Ch1", kind: "kana" }).returning().all(),
    );
    const unit = first(
      db
        .insert(units)
        .values({ chapterId: ch.id, order: 1, title: "U1", kind: "kana", dailyCap: 5 })
        .returning()
        .all(),
    );
    db.insert(cards)
      .values({
        unitId: unit.id,
        order: 1,
        frontJson: '{"char":"あ"}',
        backJson: '{"romaji":"a","mnemonic":"m"}',
      })
      .run();

    const res = await fetch(`${base}/api/map`, { headers: { cookie: sessionCookie(session.id) } });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("cache-control"), "no-store");
    const body = await res.json();
    assert.strictEqual(body.chapters.length, 1);
    assert.strictEqual(body.chapters[0].title, "Ch1");
    assert.strictEqual(body.chapters[0].units[0].status, "current");
    assert.deepStrictEqual(body.counts, { due: 0, newAvailable: 1 });
  });
});

describe("GET /api/stats", () => {
  let statsBase = "";
  let statsServer: Server;
  let statsDb: Db;

  beforeEach(async () => {
    ({ base: statsBase, server: statsServer, db: statsDb } = await serve(clientFixture()));
  });

  afterEach(() => {
    statsServer.close();
  });

  it("refuses an anonymous visitor", async () => {
    const res = await fetch(`${statsBase}/api/stats`);
    assert.strictEqual(res.status, 401);
    assert.deepStrictEqual(await res.json(), { error: "Unauthorized" });
  });

  it("reports stats and chapter progress for the signed-in user, never cached", async () => {
    const user = await seedUserIn(statsDb, "stats-ok", "pw-123456");
    const session = await createSession(statsDb, user.id, false);
    const ch = first(
      statsDb.insert(chapters).values({ order: 1, title: "Ch1", kind: "kana" }).returning().all(),
    );
    const unit = makeKanaUnit(statsDb, ch.id, 1, "U1", 5);
    const card = makeKanaCard(statsDb, unit.id, 1, "あ");
    recordReview(statsDb, user.id, card.id, Rating.Good);

    const res = await fetch(`${statsBase}/api/stats`, {
      headers: { cookie: sessionCookie(session.id) },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("cache-control"), "no-store");
    const body = await res.json();
    assert.strictEqual(body.stats.learned, 1);
    assert.strictEqual(body.stats.streak, 1);
    assert.strictEqual(body.chapters.length, 1);
    assert.strictEqual(body.chapters[0].title, "Ch1");
    assert.strictEqual(body.chapters[0].units[0].introduced, 1);
  });
});

describe("GET /api/practice", () => {
  let practiceBase = "";
  let practiceServer: Server;
  let practiceDb: Db;

  beforeEach(async () => {
    ({ base: practiceBase, server: practiceServer, db: practiceDb } = await serve(clientFixture()));
  });

  afterEach(() => {
    practiceServer.close();
  });

  it("refuses an anonymous visitor, never cached", async () => {
    const res = await fetch(`${practiceBase}/api/practice`);
    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.headers.get("cache-control"), "no-store");
  });

  it("returns only cards the user has rated at least once, tagged with topic, never another user's", async () => {
    const user = await seedUserIn(practiceDb, "practice-ok", "pw-123456");
    const other = await seedUserIn(practiceDb, "practice-other", "pw-123456");
    const session = await createSession(practiceDb, user.id, false);
    const ch = first(
      practiceDb
        .insert(chapters)
        .values({ order: 1, title: "Ch1", kind: "kana" })
        .returning()
        .all(),
    );
    const unit = makeKanaUnit(practiceDb, ch.id, 1, "U1", 5);
    const learned = makeKanaCard(practiceDb, unit.id, 1, "あ");
    const unmet = makeKanaCard(practiceDb, unit.id, 2, "い");
    recordReview(practiceDb, user.id, learned.id, Rating.Good);
    recordReview(practiceDb, other.id, unmet.id, Rating.Good);

    const res = await fetch(`${practiceBase}/api/practice`, {
      headers: { cookie: sessionCookie(session.id) },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("cache-control"), "no-store");
    const body = await res.json();
    assert.strictEqual(body.cards.length, 1);
    assert.strictEqual(body.cards[0].cardId, learned.id);
    assert.strictEqual(body.cards[0].topicId, unit.id);
    assert.strictEqual(body.cards[0].front.char, "あ");
  });

  it("groups learned topics by chapter with per-topic counts", async () => {
    const user = await seedUserIn(practiceDb, "practice-topics", "pw-123456");
    const session = await createSession(practiceDb, user.id, false);
    const ch = first(
      practiceDb
        .insert(chapters)
        .values({ order: 1, title: "Ch1", kind: "kana" })
        .returning()
        .all(),
    );
    const kanaUnit = makeKanaUnit(practiceDb, ch.id, 1, "Kana", 5);
    const kanjiUnit = first(
      practiceDb
        .insert(units)
        .values({ chapterId: ch.id, order: 2, title: "Kanji", kind: "kanji", dailyCap: 5 })
        .returning()
        .all(),
    );
    const kanaCard = makeKanaCard(practiceDb, kanaUnit.id, 1, "あ");
    const kanjiCard = first(
      practiceDb
        .insert(cards)
        .values({
          unitId: kanjiUnit.id,
          order: 1,
          frontJson: '{"char":"日"}',
          backJson: '{"meaning":"sun","reading":"にち","example_word":"日本"}',
        })
        .returning()
        .all(),
    );
    recordReview(practiceDb, user.id, kanaCard.id, Rating.Good);
    recordReview(practiceDb, user.id, kanjiCard.id, Rating.Good);

    const res = await fetch(`${practiceBase}/api/practice`, {
      headers: { cookie: sessionCookie(session.id) },
    });
    const body = await res.json();
    assert.strictEqual(body.chapters.length, 1);
    assert.strictEqual(body.chapters[0].title, "Ch1");
    assert.deepStrictEqual(body.chapters[0].topics, [
      { id: kanaUnit.id, title: "Kana", kind: "kana", learned: 1 },
      { id: kanjiUnit.id, title: "Kanji", kind: "kanji", learned: 1 },
    ]);
    assert.strictEqual(body.cards.length, 2);
  });

  it("never writes: review_logs and user_cards are unchanged after repeated reads", async () => {
    const user = await seedUserIn(practiceDb, "practice-ro", "pw-123456");
    const session = await createSession(practiceDb, user.id, false);
    const ch = first(
      practiceDb
        .insert(chapters)
        .values({ order: 1, title: "Ch1", kind: "kana" })
        .returning()
        .all(),
    );
    const unit = makeKanaUnit(practiceDb, ch.id, 1, "U1", 5);
    const card = makeKanaCard(practiceDb, unit.id, 1, "あ");
    recordReview(practiceDb, user.id, card.id, Rating.Good);

    const before = {
      userCards: practiceDb.select().from(userCards).all().length,
      reviewLogs: practiceDb.select().from(reviewLogs).all().length,
    };
    for (let i = 0; i < 3; i++) {
      await fetch(`${practiceBase}/api/practice`, {
        headers: { cookie: sessionCookie(session.id) },
      });
    }
    const after = {
      userCards: practiceDb.select().from(userCards).all().length,
      reviewLogs: practiceDb.select().from(reviewLogs).all().length,
    };
    assert.deepStrictEqual(after, before);
  });
});

function makeKanaUnit(
  testDb: Db,
  chapterId: number,
  order: number,
  title: string,
  dailyCap: number,
) {
  return first(
    testDb
      .insert(units)
      .values({ chapterId, order, title, kind: "kana", dailyCap })
      .returning()
      .all(),
  );
}

function makeKanaCard(testDb: Db, unitId: number, order: number, char: string) {
  return first(
    testDb
      .insert(cards)
      .values({
        unitId,
        order,
        frontJson: JSON.stringify({ char }),
        backJson: JSON.stringify({ romaji: char, mnemonic: "m" }),
      })
      .returning()
      .all(),
  );
}

async function seedUserIn(testDb: Db, username: string, password: string) {
  return first(
    testDb
      .insert(users)
      .values({
        username,
        passwordHash: await hashPassword(password),
        createdAt: new Date().toISOString(),
      })
      .returning()
      .all(),
  );
}

describe("GET /api/study", () => {
  let studyBase = "";
  let studyServer: Server;
  let studyDb: Db;

  beforeEach(async () => {
    ({ base: studyBase, server: studyServer, db: studyDb } = await serve(clientFixture()));
  });

  afterEach(() => {
    studyServer.close();
  });

  it("refuses an anonymous visitor", async () => {
    const res = await fetch(`${studyBase}/api/study`);
    assert.strictEqual(res.status, 401);
    assert.deepStrictEqual(await res.json(), { error: "Unauthorized" });
  });

  it("serves the current queue item with previews, never cached", async () => {
    const user = await seedUserIn(studyDb, "study-ok", "pw-123456");
    const session = await createSession(studyDb, user.id, false);
    const ch = first(
      studyDb.insert(chapters).values({ order: 1, title: "Ch1", kind: "kana" }).returning().all(),
    );
    const unit = makeKanaUnit(studyDb, ch.id, 1, "U1", 5);
    const card = makeKanaCard(studyDb, unit.id, 1, "あ");

    const res = await fetch(`${studyBase}/api/study`, {
      headers: { cookie: sessionCookie(session.id) },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("cache-control"), "no-store");
    const body = await res.json();
    assert.strictEqual(body.item.cardId, card.id);
    assert.strictEqual(body.item.unitTitle, "U1");
    assert.strictEqual(body.item.unitKind, "kana");
    assert.strictEqual(body.item.isNew, true);
    assert.deepStrictEqual(body.item.front, { char: "あ" });
    assert.deepStrictEqual(
      body.item.previews.map((preview: { label: string }) => preview.label),
      ["Again", "Hard", "Good", "Easy"],
    );
    assert.strictEqual(body.curriculumFinished, false);
    assert.strictEqual(body.laterToday, null);
  });

  it("reports done for now when nothing is due and today's new cards are spent", async () => {
    const user = await seedUserIn(studyDb, "study-done", "pw-123456");
    const session = await createSession(studyDb, user.id, false);
    const ch = first(
      studyDb.insert(chapters).values({ order: 1, title: "Ch", kind: "kana" }).returning().all(),
    );
    const unit = makeKanaUnit(studyDb, ch.id, 1, "U1", 0);
    makeKanaCard(studyDb, unit.id, 1, "あ");

    const res = await fetch(`${studyBase}/api/study`, {
      headers: { cookie: sessionCookie(session.id) },
    });
    const body = await res.json();
    assert.strictEqual(body.item, null);
    assert.strictEqual(body.curriculumFinished, false);
    assert.strictEqual(body.laterToday, null);
  });

  it("reports curriculumFinished once every card is introduced", async () => {
    const user = await seedUserIn(studyDb, "study-finished", "pw-123456");
    const session = await createSession(studyDb, user.id, false);
    const ch = first(
      studyDb.insert(chapters).values({ order: 1, title: "Ch", kind: "kana" }).returning().all(),
    );
    const unit = makeKanaUnit(studyDb, ch.id, 1, "U1", 5);
    const card = makeKanaCard(studyDb, unit.id, 1, "あ");
    recordReview(studyDb, user.id, card.id, Rating.Easy);

    const res = await fetch(`${studyBase}/api/study`, {
      headers: { cookie: sessionCookie(session.id) },
    });
    const body = await res.json();
    assert.strictEqual(body.item, null);
    assert.strictEqual(body.curriculumFinished, true);
    assert.strictEqual(body.laterToday, null);
  });

  it("reports laterToday when an introduced card comes back due later today", async () => {
    const user = await seedUserIn(studyDb, "study-later", "pw-123456");
    const session = await createSession(studyDb, user.id, false);
    const ch = first(
      studyDb.insert(chapters).values({ order: 1, title: "Ch", kind: "kana" }).returning().all(),
    );
    const unit1 = makeKanaUnit(studyDb, ch.id, 1, "U1", 1);
    const unit2 = makeKanaUnit(studyDb, ch.id, 2, "U2", 1);
    const card1 = makeKanaCard(studyDb, unit1.id, 1, "あ");
    makeKanaCard(studyDb, unit2.id, 1, "い");
    recordReview(studyDb, user.id, card1.id, Rating.Again);

    const res = await fetch(`${studyBase}/api/study`, {
      headers: { cookie: sessionCookie(session.id) },
    });
    const body = await res.json();
    assert.strictEqual(body.item, null);
    assert.strictEqual(body.curriculumFinished, false);
    assert.strictEqual(typeof body.laterToday, "string");
  });
});

describe("POST /api/study/rate", () => {
  let rateBase = "";
  let rateServer: Server;
  let rateDb: Db;

  beforeEach(async () => {
    ({ base: rateBase, server: rateServer, db: rateDb } = await serve(clientFixture()));
  });

  afterEach(() => {
    rateServer.close();
  });

  async function seedCard(username: string) {
    const user = await seedUserIn(rateDb, username, "pw-123456");
    const session = await createSession(rateDb, user.id, false);
    const ch = first(
      rateDb.insert(chapters).values({ order: 1, title: "Ch", kind: "kana" }).returning().all(),
    );
    const unit = makeKanaUnit(rateDb, ch.id, 1, "U1", 5);
    const card = makeKanaCard(rateDb, unit.id, 1, "あ");
    return { user, session, card };
  }

  async function rate(sessionId: string, body: unknown, origin = rateBase) {
    return fetch(`${rateBase}/api/study/rate`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: sessionCookie(sessionId), origin },
      body: JSON.stringify(body),
    });
  }

  it("refuses an anonymous visitor", async () => {
    const res = await fetch(`${rateBase}/api/study/rate`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: rateBase },
      body: JSON.stringify({ cardId: 1, rating: 3 }),
    });
    assert.strictEqual(res.status, 401);
  });

  it("refuses a request from another origin", async () => {
    const { session, card } = await seedCard("rate-cross-origin");
    const res = await rate(session.id, { cardId: card.id, rating: 3 }, "https://evil.example");
    assert.strictEqual(res.status, 403);
  });

  it("rejects a non-integer cardId or an out-of-range rating", async () => {
    const { session, card } = await seedCard("rate-invalid");
    const invalidBodies = [
      { cardId: card.id, rating: 0 },
      { cardId: card.id, rating: 5 },
      { cardId: 1.5, rating: 3 },
      { cardId: card.id },
      {},
    ];
    for (const invalidBody of invalidBodies) {
      const res = await rate(session.id, invalidBody);
      assert.strictEqual(res.status, 400);
      assert.deepStrictEqual(await res.json(), { error: "Invalid review." });
    }
  });

  it("rejects a mismatched card with 409 and records nothing", async () => {
    const { user, session, card } = await seedCard("rate-mismatch");
    const res = await rate(session.id, { cardId: card.id + 1, rating: 3 });
    assert.strictEqual(res.status, 409);
    assert.deepStrictEqual(await res.json(), {
      error: "That card already moved on — showing your current card.",
    });
    const rows = rateDb.select().from(reviewLogs).where(eq(reviewLogs.userId, user.id)).all();
    assert.strictEqual(rows.length, 0);
  });

  it("accepts the expected card and records the review", async () => {
    const { user, session, card } = await seedCard("rate-ok");
    const res = await rate(session.id, { cardId: card.id, rating: 3 });
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { ok: true });

    const logRow = first(
      rateDb.select().from(reviewLogs).where(eq(reviewLogs.userId, user.id)).all(),
    );
    assert.strictEqual(logRow.rating, 3);
    const ucRow = first(rateDb.select().from(userCards).where(eq(userCards.userId, user.id)).all());
    assert.strictEqual(ucRow.cardId, card.id);
  });
});

describe("POST /logout", () => {
  it("invalidates the session, clears the cookie, and reports /login", async () => {
    const user = await seedUser("logout-ok", "pw-123456");
    const session = await createSession(db, user.id, false);
    const res = await fetch(`${base}/logout`, {
      method: "POST",
      headers: { cookie: sessionCookie(session.id), origin: base },
    });
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { redirectTo: "/login" });
    assert.match(String(res.headers.get("set-cookie")), /session=; .*Max-Age=0/);

    const guarded = await fetch(`${base}/`, {
      headers: { cookie: sessionCookie(session.id) },
      redirect: "manual",
    });
    assert.strictEqual(guarded.status, 303);
  });

  it("still succeeds when no session cookie is present", async () => {
    const res = await fetch(`${base}/logout`, { method: "POST", headers: { origin: base } });
    assert.strictEqual(res.status, 200);
  });

  it("refuses a request from another origin", async () => {
    const user = await seedUser("logout-cross-origin", "pw-123456");
    const session = await createSession(db, user.id, false);
    const res = await fetch(`${base}/logout`, {
      method: "POST",
      headers: { cookie: sessionCookie(session.id), origin: "https://evil.example" },
    });
    assert.strictEqual(res.status, 403);
  });
});
