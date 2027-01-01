import assert from "node:assert/strict";
import { waitFor } from "../lib/cdp.mjs";
import { startServer, stopServer } from "../lib/harness.mjs";

const APP_PORT = 4715;
const METRICS_PORT = 4716;

async function counters() {
  const res = await fetch(`http://127.0.0.1:${METRICS_PORT}/metrics`);
  assert.equal(res.status, 200);
  const text = await res.text();
  return text.replace(/^app_memory_bytes \d+$/m, "");
}

export async function run({ cdp, repoRoot, dataDir, user, log }) {
  const server = await startServer(repoRoot, dataDir, APP_PORT, {
    METRICS_PORT: String(METRICS_PORT),
  });
  const base = `http://127.0.0.1:${APP_PORT}`;
  try {
    await cdp.navigate(`${base}/login`);
    const body = JSON.stringify({ ...user, remember: false });
    const status = await cdp.evalExpr(`fetch("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: ${JSON.stringify(body)},
    }).then((res) => res.status)`);
    assert.equal(status, 200);
    await cdp.navigate(`${base}/study`);
    await waitFor(async () => (await counters()).includes('app_pages_total{page="study"} 1\n'), {
      label: "a full load of Study counts once",
    });

    await cdp.clickOn(`document.querySelector('header a[href="/stats"]')`);
    await waitFor(() => cdp.evalExpr('document.body.innerText.includes("Your progress")'), {
      label: "Stats is visible after in-app navigation",
    });
    await cdp.evalExpr(`void setTimeout(() => { throw new Error("test fault"); })`);
    const baseline = await waitFor(
      async () => {
        const current = await counters();
        return current.includes('app_browser_errors_total{page="stats"} 1\n') && current;
      },
      { label: "an uncaught browser fault is counted" },
    );
    assert.match(baseline, /^app_pages_total\{page="stats"\} 0$/m);

    const refused = await cdp.evalExpr(`Promise.all([
      { kind: "page", page: "made-up", seconds: 1 },
      { kind: "page", page: "stats", seconds: -1 },
    ].map((message) => fetch("/api/numbers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(message),
    }).then((res) => res.status)))`);
    assert.deepEqual(refused, [400, 400]);
    assert.equal(await counters(), baseline);
    await log(
      "Full loads and uncaught faults count, while in-app moves and malformed reports do not.",
    );
  } finally {
    await stopServer(server);
  }
}
