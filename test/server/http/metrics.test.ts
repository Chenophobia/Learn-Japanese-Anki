import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { join } from "node:path";
import { test } from "node:test";
import { Rating } from "ts-fsrs";
import { createSession, SESSION_COOKIE } from "../../../src/server/auth/session.ts";
import { first } from "../../../src/server/db/rows.ts";
import { users } from "../../../src/server/db/schema.ts";
import { requestListener } from "../../../src/server/http/app.ts";
import { startMetrics } from "../../../src/server/http/metrics.ts";
import { createNumbers } from "../../../src/server/numbers.ts";
import { nextQueueItem } from "../../../src/server/queue.ts";
import { seedIfEmpty } from "../../../src/server/seed/run.ts";
import { createTestDb } from "../../support/test-db.ts";
import { clientFixture } from "./serve.ts";

const PARTS = "login_page page login map study rate practice stats talk audio other".split(" ");
const PAGES = "map study practice talk stats other".split(" ");
const EXPECTED_COUNTERS = [
  ...PARTS.flatMap((part) => [
    ...["ok", "refused", "failed"].map(
      (result) => `app_requests_total{part="${part}",result="${result}"}`,
    ),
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
  const lines = text.split("\n").filter((line) => line && !line.startsWith("#"));
  const values = new Map(
    lines.map((line) => {
      const space = line.lastIndexOf(" ");
      return [line.slice(0, space), Number(line.slice(space + 1))];
    }),
  );
  assert.equal(values.size, lines.length);
  return values;
}

test("the private metrics endpoint exposes exactly the agreed names and labels", async (t) => {
  const appPort = 4712;
  const appAddress = `http://127.0.0.1:${appPort}`;
  const numbers = createNumbers('release"1');
  const scrape = () => fetch("http://127.0.0.1:4711/metrics");
  assert.equal(startMetrics(undefined, appPort, numbers), null);
  const metrics = startMetrics("4711", appPort, numbers);
  assert.ok(metrics);
  t.after(() => metrics.close());
  await once(metrics, "listening");

  const response = await scrape();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/plain; version=0.0.4; charset=utf-8");
  const text = await response.text();
  assert.deepEqual(
    text
      .split("\n")
      .filter((line) => line.startsWith("# TYPE"))
      .sort(),
    [
      "# TYPE app_browser_errors_total counter",
      "# TYPE app_info gauge",
      "# TYPE app_memory_bytes gauge",
      "# TYPE app_page_seconds_total counter",
      "# TYPE app_pages_total counter",
      "# TYPE app_request_seconds_total counter",
      "# TYPE app_requests_total counter",
      "# TYPE app_slow_requests_total counter",
    ],
  );
  const initial = samples(text);
  assert.equal(initial.get('app_info{version="release\\"1"}'), 1);
  assert.ok((initial.get("app_memory_bytes") ?? 0) > 0);
  initial.delete('app_info{version="release\\"1"}');
  initial.delete("app_memory_bytes");
  assert.deepEqual(initial, new Map(EXPECTED_COUNTERS.map((name) => [name, 0])));

  const db = createTestDb();
  seedIfEmpty(db);
  const user = first(
    db
      .insert(users)
      .values({
        username: "test-user",
        passwordHash: "unused",
        createdAt: new Date().toISOString(),
      })
      .returning()
      .all(),
  );
  const session = await createSession(db, user.id, false);
  const cookie = `${SESSION_COOKIE}=${session.id}`;
  const config = { clientDir: clientFixture(), db, numbers };
  const app = createServer(requestListener(config, () => {})).listen(appPort, "127.0.0.1");
  t.after(() => app.close());
  await once(app, "listening");

  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${appAddress}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: appAddress, ...headers },
      body: JSON.stringify(body),
    });
  const browserReport = (body: unknown, headers = { cookie }) =>
    post("/api/numbers", body, headers);
  const counters = async () => {
    const values = samples(await (await scrape()).text());
    values.delete("app_memory_bytes");
    return values;
  };

  const fromApp = await fetch(`${appAddress}/metrics`, { headers: { cookie } });
  assert.doesNotMatch(await fromApp.text(), /app_requests_total/);
  assert.equal((await fetch(`${appAddress}/study`, { headers: { cookie } })).status, 200);
  assert.equal((await fetch(`${appAddress}/login`, { method: "HEAD" })).status, 200);
  const card = nextQueueItem(db, user.id, new Date());
  assert.ok(card);
  const rating = { cardId: card.cardId, rating: Rating.Good };
  assert.equal((await post("/api/study/rate", rating, { cookie })).status, 200);
  assert.equal((await post("/api/login", { username: "missing", password: "" })).status, 400);

  const good = { kind: "page", page: "study", seconds: 1.5 };
  const before = await counters();
  for (const body of [
    { ...good, page: "made-up" },
    { ...good, kind: "made-up" },
    { ...good, seconds: -1 },
    { ...good, seconds: 601 },
    { ...good, seconds: "1" },
    { kind: "fault", page: "study", message: "extra" },
  ]) {
    assert.equal((await browserReport(body)).status, 400);
  }
  assert.equal((await post("/api/numbers", good)).status, 401);
  assert.equal(
    (await post("/api/numbers", good, { cookie, origin: "https://example.test" })).status,
    403,
  );
  assert.equal(
    (await post("/api/numbers", good, { cookie, "sec-fetch-site": "same-site" })).status,
    403,
  );
  assert.deepEqual(await counters(), before);

  assert.equal((await browserReport(good)).status, 204);
  assert.equal((await browserReport({ kind: "fault", page: "talk" })).status, 204);
  const shown = await counters();
  assert.equal(shown.get('app_pages_total{page="study"}'), 1);
  assert.equal(shown.get('app_page_seconds_total{page="study"}'), 1.5);
  assert.equal(shown.get('app_browser_errors_total{page="talk"}'), 1);
  assert.equal(shown.get('app_requests_total{part="page",result="ok"}'), 1);
  assert.equal(shown.get('app_requests_total{part="login_page",result="ok"}'), 1);
  assert.equal(shown.get('app_requests_total{part="rate",result="ok"}'), 1);
  assert.equal(shown.get('app_requests_total{part="login",result="refused"}'), 1);
  assert.ok((shown.get('app_request_seconds_total{part="login"}') ?? 0) > 0);

  config.clientDir = join(config.clientDir, "missing");
  t.mock.method(console, "error", () => {});
  assert.equal((await fetch(`${appAddress}/login`)).status, 500);
  assert.equal((await counters()).get('app_requests_total{part="login_page",result="failed"}'), 1);
});

test("slow requests are counted only above one second", () => {
  const numbers = createNumbers();
  numbers.answered("other", 500, 1);
  numbers.answered("other", 500, 1.5);
  const values = samples(numbers.text());
  assert.equal(values.get('app_info{version="unknown"}'), 1);
  assert.equal(values.get('app_requests_total{part="other",result="failed"}'), 2);
  assert.equal(values.get('app_request_seconds_total{part="other"}'), 2.5);
  assert.equal(values.get('app_slow_requests_total{part="other"}'), 1);
});
