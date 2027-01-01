import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { describe, it } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod/mini";
import { requestListener } from "../../../src/server/http/app.ts";
import { createErrorReporter } from "../../../src/server/http/error-reporter.ts";
import { createTestDb } from "../../support/test-db.ts";
import { clientFixture, portOf } from "./serve.ts";

type Received = { path: string; auth: string | undefined; body: string };

const reportedEventSchema = z.object({
  request: z.object({ method: z.string(), url: z.string() }),
  exception: z.object({
    values: z.array(
      z.object({
        type: z.string(),
        value: z.string(),
        stacktrace: z.object({ frames: z.array(z.object({ filename: z.string() })) }),
      }),
    ),
  }),
});

async function listen(server: Server): Promise<number> {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return portOf(server);
}

async function startTracker() {
  const received: Received[] = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk: Buffer) => {
      body += chunk.toString();
    });
    req.on("end", () => {
      received.push({ path: req.url ?? "", auth: req.headers["x-sentry-auth"]?.toString(), body });
      res.end("{}");
    });
  });
  const port = await listen(server);
  return { received, server, dsn: `http://publickey@127.0.0.1:${port}/7` };
}

async function withApp(
  client: { clientDir: string },
  dsn: string | undefined,
  run: (base: string) => Promise<void>,
) {
  const config = {
    get clientDir() {
      return client.clientDir;
    },
    db: createTestDb(),
  };
  const app = createServer(requestListener(config, createErrorReporter(dsn)));
  const port = await listen(app);
  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    console.error = originalConsoleError;
    app.close();
  }
}

const MISSING_CLIENT = "/nonexistent-client-dir";

describe("error reporting", () => {
  it("sends an unexpected error with its method and path, and nothing the visitor typed", async () => {
    const tracker = await startTracker();
    try {
      const brokenClient = {
        get clientDir(): string {
          throw new Error("Cannot load the client");
        },
      };
      await withApp(brokenClient, tracker.dsn, async (base) => {
        const failing = await fetch(`${base}/login?next=private-query-text`, {
          headers: { cookie: "theme=dark" },
        });
        assert.equal(failing.status, 500);
        await delay(100);
        assert.equal(tracker.received.length, 1);
        const [report] = tracker.received;
        assert.ok(report);
        assert.equal(report.path, "/api/7/store/");
        assert.match(report.auth ?? "", /sentry_key=publickey/);
        const event = reportedEventSchema.parse(JSON.parse(report.body));
        assert.deepEqual(event.request, { method: "GET", url: "/login" });
        assert.equal(event.exception.values[0]?.type, "Error");
        assert.equal(event.exception.values[0]?.value, "Cannot load the client");
        assert.ok(
          event.exception.values[0]?.stacktrace.frames.some((frame) =>
            frame.filename.endsWith("/error-reporter.test.ts"),
          ),
        );
        assert.equal(report.body.includes("private-query-text"), false);
        assert.equal(report.body.includes("theme=dark"), false);
      });
    } finally {
      tracker.server.close();
    }
  });

  it("does not report the rejections the app makes on purpose", async () => {
    const tracker = await startTracker();
    try {
      await withApp({ clientDir: clientFixture() }, tracker.dsn, async (base) => {
        assert.equal((await fetch(`${base}/api/map`)).status, 401);
        assert.equal((await fetch(`${base}/api/nope`, { method: "POST" })).status, 404);
        assert.equal((await fetch(`${base}/`, { redirect: "manual" })).status, 303);
        const malformed = await fetch(`${base}/api/login`, {
          method: "POST",
          headers: { origin: base, "content-type": "application/json" },
          body: "{nope",
        });
        assert.equal(malformed.status, 400);
        assert.equal((await fetch(`${base}//`)).status, 400);
        await delay(100);
        assert.deepEqual(tracker.received, []);
      });
    } finally {
      tracker.server.close();
    }
  });

  it("sends nothing when no DSN is set", async () => {
    const originalFetch = globalThis.fetch;
    const fetched: string[] = [];
    globalThis.fetch = (input, init) => {
      fetched.push(String(input));
      return originalFetch(input, init);
    };
    try {
      await withApp({ clientDir: MISSING_CLIENT }, undefined, async (base) => {
        assert.equal((await fetch(`${base}/login`)).status, 500);
        await delay(50);
        assert.deepEqual(fetched, [`${base}/login`]);
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("still answers when the tracker is down or the DSN is not an address", async () => {
    const closed = createServer();
    const port = await listen(closed);
    closed.close();
    for (const dsn of [`http://publickey@127.0.0.1:${port}/7`, "not a dsn"]) {
      await withApp({ clientDir: MISSING_CLIENT }, dsn, async (base) => {
        const failing = await fetch(`${base}/login`);
        assert.equal(failing.status, 500);
        assert.equal(await failing.text(), "Internal error");
      });
    }
  });
});
