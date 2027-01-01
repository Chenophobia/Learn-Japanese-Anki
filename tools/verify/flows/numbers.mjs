import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { sleep, waitFor } from "../lib/cdp.mjs";
import { findFreePort, startServer, stopServer } from "../lib/harness.mjs";

const SETTLE_MS = 1000;

async function signIn(cdp, base, user) {
  await cdp.navigate(`${base}/login`);
  const status = await cdp.evalExpr(`(async () => {
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: ${JSON.stringify(JSON.stringify({ ...user, remember: false }))},
    });
    return res.status;
  })()`);
  if (status !== 200) throw new Error(`sign-in answered ${status}`);
}

async function counts(address) {
  const text = await (await fetch(address)).text();
  const value = (name) => {
    const line = text.split("\n").find((row) => row.startsWith(`${name} `));
    if (!line) throw new Error(`no line ${name}`);
    return Number(line.slice(name.length + 1));
  };
  return { text, value };
}

function browserCounts({ text }) {
  return text
    .split("\n")
    .filter((line) => /^app_(pages|page_seconds|browser_errors)_total/.test(line))
    .join("\n");
}

async function fullLoad({ cdp, base, address, log }, page) {
  await cdp.navigate(`${base}/${page}`);
  const shown = await waitFor(
    async () => {
      const now = await counts(address);
      return now.value(`app_pages_total{page="${page}"}`) === 1 ? now : null;
    },
    { label: `a full load of /${page} is counted` },
  );
  const seconds = shown.value(`app_page_seconds_total{page="${page}"}`);
  if (!(seconds > 0)) throw new Error(`/${page} took ${seconds} s`);
  await log(`full load of /${page} counted once, ${seconds} s until it showed`);
}

async function moveInside({ cdp, address, log }) {
  const before = browserCounts(await counts(address));
  await cdp.clickOn(`document.querySelector('header a[href="/stats"]')`);
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("Your progress")`), {
    label: "Stats is shown after a move inside the app",
  });
  await sleep(SETTLE_MS);
  const after = browserCounts(await counts(address));
  if (after !== before) throw new Error(`a move inside the app changed counts:\n${after}`);
  await log("a move inside the app counts no page");
}

async function uncaughtFault({ cdp, address, log }) {
  const name = 'app_browser_errors_total{page="stats"}';
  const before = (await counts(address)).value(name);
  await cdp.evalExpr(`void setTimeout(() => { throw new Error("verify fault"); })`);
  await waitFor(async () => (await counts(address)).value(name) === before + 1, {
    label: "the uncaught error is counted",
  });
  await log(`an uncaught error raised ${name} from ${before} to ${before + 1}`);
}

async function refused({ cdp, base, address, log }) {
  const before = browserCounts(await counts(address));
  const statuses = await cdp.evalExpr(`Promise.all(
    [
      { kind: "page", page: "secret", seconds: 1 },
      { kind: "page", page: "stats", seconds: -1 },
    ].map(async (message) => {
      const res = await fetch("/api/numbers", { method: "POST", body: JSON.stringify(message) });
      return res.status;
    }),
  )`);
  const signedOut = await fetch(`${base}/api/numbers`, {
    method: "POST",
    headers: { origin: base },
    body: JSON.stringify({ kind: "fault", page: "stats" }),
  });
  const all = [...statuses, signedOut.status].join(" ");
  if (all !== "400 400 401") throw new Error(`refusals answered ${all}`);
  const after = browserCounts(await counts(address));
  if (after !== before) throw new Error(`a refused message changed counts:\n${after}`);
  await log("made-up words, a wrong time and a signed-out sender are refused and change nothing");
}

async function cannotSend({ cdp, base, log, shot }) {
  await cdp.send("Network.enable");
  await cdp.send("Network.setBlockedURLs", { urls: ["*/api/numbers"] });
  await cdp.navigate(`${base}/stats`);
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("Your progress")`), {
    label: "Stats is shown while the numbers can't be sent",
  });
  await cdp.clickOn(`document.querySelector('header a[href="/study"]')`);
  await waitFor(() => cdp.evalExpr(`document.body.innerText.includes("Show answer")`), {
    label: "Study works while the numbers can't be sent",
  });
  await shot("02-cannot-send");
  await log("with /api/numbers blocked, pages load and the app works as before");
}

export async function run(context) {
  const { cdp, repoRoot, dataDir, user, shot } = context;
  const port = await findFreePort();
  const metricsPort = await findFreePort();
  const server = await startServer(repoRoot, dataDir, port, { METRICS_PORT: String(metricsPort) });
  try {
    const base = `http://127.0.0.1:${port}`;
    const address = `http://127.0.0.1:${metricsPort}/metrics`;
    const evidence = (name, text) => writeFile(join(repoRoot, ".verify-evidence", name), text);
    await evidence("numbers-before.txt", (await counts(address)).text);
    const step = { ...context, base, address };
    await signIn(cdp, base, user);
    await fullLoad(step, "study");
    await fullLoad(step, "talk");
    await shot("01-talk");
    await moveInside(step);
    await uncaughtFault(step);
    await refused(step);
    await cannotSend(step);
    await evidence("numbers-after.txt", (await counts(address)).text);
  } finally {
    await stopServer(server);
  }
}
