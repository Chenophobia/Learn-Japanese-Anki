import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import { after, before, describe, it } from "node:test";
import { hashPassword } from "../../../src/server/auth/password.ts";
import { createSession, SESSION_COOKIE } from "../../../src/server/auth/session.ts";
import type { Db } from "../../../src/server/db/connect.ts";
import { first } from "../../../src/server/db/rows.ts";
import { cards, chapters, units, users } from "../../../src/server/db/schema.ts";
import { requestListener } from "../../../src/server/http/app.ts";
import { startMetrics } from "../../../src/server/http/metrics.ts";
import { createNumbers, type Numbers } from "../../../src/server/numbers.ts";
import { createTestDb } from "../../support/test-db.ts";
import { clientFixture, portOf } from "./serve.ts";

const PARTS = "login_page page login map study rate practice stats talk audio other".split(" ");
const PAGES = "map study practice talk stats other".split(" ");

const EXPECTED = [
  'app_info{version="1.2.3"}',
  "app_memory_bytes",
  ...PARTS.flatMap((part) => [
    `app_requests_total{part="${part}",result="ok"}`,
    `app_requests_total{part="${part}",result="refused"}`,
    `app_requests_total{part="${part}",result="failed"}`,
    `app_request_seconds_total{part="${part}"}`,
    `app_slow_requests_total{part="${part}"}`,
  ]),
  ...PAGES.flatMap((page) => [
    `app_pages_total{page="${page}"}`,
    `app_page_seconds_total{page="${page}"}`,
    `app_browser_errors_total{page="${page}"}`,
  ]),
];

function samples(text: string): Map<string, number> {
  const lines = text.split("\n").filter((line) => line !== "" && !line.startsWith("#"));
  return new Map(
    lines.map((line) => {
      const space = line.lastIndexOf(" ");
      return [line.slice(0, space), Number(line.slice(space + 1))];
    }),
  );
}

async function metricsServer(numbers: Numbers, host?: string): Promise<Server> {
  for (let port = 7660; port <= 7669; port++) {
    const server = startMetrics(String(port), 0, host, numbers);
    assert.ok(server);
    const listening = await once(server, "listening").then(
      () => true,
      () => false,
    );
    if (listening) return server;
  }
  throw new Error("no free port from 7660 to 7669");
}

async function startApp(clientDir: string, db: Db, numbers: Numbers) {
  const server = createServer(requestListener({ clientDir, db, numbers }, () => {}));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { server, base: `http://127.0.0.1:${portOf(server)}` };
}

async function signedIn(db: Db): Promise<string> {
  const values = {
    username: "numbers",
    passwordHash: await hashPassword("pw-123456"),
    createdAt: new Date().toISOString(),
  };
  const user = first(db.insert(users).values(values).returning().all());
  const session = await createSession(db, user.id, false);
  return `${SESSION_COOKIE}=${session.id}`;
}

function post(base: string, path: string, body: unknown, headers: Record<string, string> = {}) {
  return fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base, ...headers },
    body: JSON.stringify(body),
  });
}

describe("the numbers on their own port", () => {
  it("shows every name and label, each 0 before first use, and never on the app", async () => {
    const numbers = createNumbers("1.2.3");
    const metrics = await metricsServer(numbers);
    const app = await startApp(clientFixture(), createTestDb(), numbers);
    try {
      const address = `http://127.0.0.1:${portOf(metrics)}`;
      const res = await fetch(`${address}/metrics`);
      assert.equal(res.headers.get("content-type"), "text/plain; version=0.0.4; charset=utf-8");
      const shown = samples(await res.text());
      assert.deepEqual([...shown.keys()].sort(), [...EXPECTED].sort());
      for (const [name, value] of shown) {
        if (!name.startsWith("app_info") && name !== "app_memory_bytes") {
          assert.equal(value, 0, name);
        }
      }
      assert.equal((await fetch(`${address}/`)).status, 404);
      const fromApp = await fetch(`${app.base}/metrics`, { redirect: "manual" });
      assert.equal((await fromApp.text()).includes("app_requests_total"), false);
    } finally {
      metrics.close();
      app.server.close();
    }
  });

  it("keeps the numbers on this machine with an empty HOST", async () => {
    const metrics = await metricsServer(createNumbers("1.2.3"), "");
    const address = metrics.address();
    metrics.close();
    assert.ok(address !== null && typeof address === "object");
    assert.equal(address.address, "127.0.0.1");
  });

  it("listens nowhere without the setting", () => {
    const numbers = createNumbers("1.2.3");
    assert.equal(startMetrics(undefined, 0, undefined, numbers), null);
    assert.equal(startMetrics("", 0, undefined, numbers), null);
  });
});

describe("what raises the counts", () => {
  const numbers = createNumbers("1.2.3");
  const db = createTestDb();
  let app: Awaited<ReturnType<typeof startApp>>;
  let cookie = "";

  before(async () => {
    app = await startApp(clientFixture(), db, numbers);
    cookie = await signedIn(db);
  });

  after(() => {
    app.server.close();
  });

  const count = (name: string) => samples(numbers.text()).get(name);
  const allButMemory = () => numbers.text().replace(/^app_memory_bytes \d+$/m, "");

  it("changes nothing for made-up words, a wrong time, a stranger or another site", async () => {
    const good = { kind: "page", page: "study", seconds: 1 };
    const untouched = allButMemory();
    const malformed = [
      { ...good, page: "secret" },
      { ...good, kind: "secret" },
      { ...good, extra: "secret" },
      { ...good, seconds: -1 },
      { ...good, seconds: 601 },
      { ...good, seconds: "1" },
      { kind: "fault", page: "study", message: "secret" },
    ];
    for (const body of malformed) {
      assert.equal((await post(app.base, "/api/numbers", body, { cookie })).status, 400);
    }
    assert.equal((await post(app.base, "/api/numbers", good)).status, 401);
    const foreign = { cookie, origin: "https://evil.example" };
    assert.equal((await post(app.base, "/api/numbers", good, foreign)).status, 403);
    assert.equal(allButMemory(), untouched);
  });

  it("counts a page and a fault from a signed-in browser", async () => {
    const page = { kind: "page", page: "study", seconds: 1.5 };
    assert.equal((await post(app.base, "/api/numbers", page, { cookie })).status, 204);
    const fault = { kind: "fault", page: "talk" };
    assert.equal((await post(app.base, "/api/numbers", fault, { cookie })).status, 204);
    assert.equal(count('app_pages_total{page="study"}'), 1);
    assert.equal(count('app_page_seconds_total{page="study"}'), 1.5);
    assert.equal(count('app_browser_errors_total{page="talk"}'), 1);
  });

  it("counts opened pages, an answered card and a wrong sign-in", async () => {
    const chapter = first(
      db.insert(chapters).values({ order: 1, title: "Ch", kind: "kana" }).returning().all(),
    );
    const unitValues = { chapterId: chapter.id, order: 1, title: "U", dailyCap: 5 };
    const unit = first(
      db
        .insert(units)
        .values({ ...unitValues, kind: "kana" })
        .returning()
        .all(),
    );
    const faces = { frontJson: '{"char":"a"}', backJson: '{"romaji":"a","mnemonic":"m"}' };
    const cardValues = { unitId: unit.id, order: 1, ...faces };
    const card = first(db.insert(cards).values(cardValues).returning().all());
    await fetch(`${app.base}/study`, { headers: { cookie } });
    await fetch(`${app.base}/login`, { method: "HEAD" });
    const rating = { cardId: card.id, rating: 3 };
    assert.equal((await post(app.base, "/api/study/rate", rating, { cookie })).status, 200);
    const wrong = { username: "numbers", password: "wrong", remember: false };
    assert.equal((await post(app.base, "/api/login", wrong)).status, 400);
    assert.equal((await fetch(`${app.base}//`)).status, 400);
    assert.equal(count('app_requests_total{part="page",result="ok"}'), 1);
    assert.equal(count('app_requests_total{part="login_page",result="ok"}'), 1);
    assert.equal(count('app_requests_total{part="rate",result="ok"}'), 1);
    assert.equal(count('app_requests_total{part="login",result="refused"}'), 1);
    assert.equal(count('app_requests_total{part="other",result="refused"}'), 1);
    assert.ok((count('app_request_seconds_total{part="login"}') ?? 0) > 0);
  });

  it("counts a fault in the server as failed", async () => {
    const broken = await startApp("/nonexistent-client-dir", db, numbers);
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      assert.equal((await fetch(`${broken.base}/login`)).status, 500);
      assert.equal(count('app_requests_total{part="login_page",result="failed"}'), 1);
    } finally {
      console.error = originalConsoleError;
      broken.server.close();
    }
  });
});
