#!/usr/bin/env node
import { appendFile, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { CdpSession } from "./lib/cdp.mjs";
import {
  buildClient,
  createVerifyUser,
  findFreePort,
  makeDataDir,
  openIsolatedTab,
  startChrome,
  startServer,
  stopChrome,
  stopServer,
  VERIFY_USER,
} from "./lib/harness.mjs";

const repoRoot = process.cwd();
const flowsDir = join(repoRoot, "tools/verify/flows");
const evidenceDir = join(repoRoot, ".verify-evidence");
const available = (await readdir(flowsDir))
  .filter((f) => f.endsWith(".mjs"))
  .map((f) => f.slice(0, -4))
  .sort();
const LIVE_FLOWS = ["signed-out"];
const liveUrl = process.env.VERIFY_BASE_URL?.replace(/\/+$/, "");
const [, , wanted, shard, ...extraArgs] = process.argv;
const live = wanted === "live";

if (
  !wanted ||
  (!["all", "live"].includes(wanted) && !available.includes(wanted)) ||
  (shard !== undefined && wanted !== "all") ||
  extraArgs.length > 0
) {
  console.error(
    `usage: node tools/verify/drive.mjs <${available.join("|")}|live|all [part/total]>`,
  );
  process.exit(1);
}
if (live && !liveUrl) {
  console.error("live needs VERIFY_BASE_URL, the address of the deployed app");
  process.exit(1);
}
if (liveUrl && !live) {
  console.error("VERIFY_BASE_URL is set: only `live` may run against a deployed app");
  process.exit(1);
}

function shardFlows(spec) {
  const [part, total] = spec.split("/").map(Number);
  if (
    !/^[1-9]\d*\/[1-9]\d*$/.test(spec) ||
    !Number.isSafeInteger(part) ||
    !Number.isSafeInteger(total) ||
    part > total
  ) {
    console.error("part/total must use positive integers with part no greater than total");
    process.exit(1);
  }
  return available.filter((_, index) => index % total === part - 1);
}

function flowsFor(name) {
  if (name === "live") return LIVE_FLOWS;
  if (name === "all") return shard === undefined ? available : shardFlows(shard);
  return [name];
}

const flowNames = flowsFor(wanted);
await mkdir(evidenceDir, { recursive: true });

function logger(name) {
  const path = join(evidenceDir, `${name}.log`);
  return async (line) => {
    console.log(`[${name}] ${line}`);
    await appendFile(path, `[${new Date().toISOString()}] ${line}\n`);
  };
}

async function runFlow(name, context) {
  const log = logger(name);
  await writeFile(join(evidenceDir, `${name}.log`), "");
  const tab = await openIsolatedTab(context.cdpPort, CdpSession);
  const cdp = new CdpSession(tab.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  const shot = (label) => cdp.screenshot(join(evidenceDir, `${name}-${label}.png`));
  try {
    const flow = await import(pathToFileURL(join(flowsDir, `${name}.mjs`)).href);
    const { browser, browserContextId } = tab;
    await flow.run({ ...context, cdp, browser, browserContextId, log, shot });
    await log("PASS");
    return true;
  } catch (err) {
    await log(`FAILED: ${String(err.message).split("\n")[0]}`);
    await log(err.stack ?? "no stack");
    await shot("failure").catch(() => {});
    return false;
  } finally {
    cdp.close();
    await tab.close();
  }
}

async function startLocalApp() {
  const dataDir = await makeDataDir();
  buildClient(repoRoot);
  createVerifyUser(repoRoot, dataDir);
  const port = await findFreePort();
  const server = await startServer(repoRoot, dataDir, port);
  return { baseUrl: `http://127.0.0.1:${port}`, dataDir, server, user: VERIFY_USER };
}

let local;
let chrome;
let failed = 0;
try {
  if (!live) local = await startLocalApp();
  const cdpPort = await findFreePort();
  chrome = await startChrome(cdpPort);
  const context = {
    baseUrl: local?.baseUrl ?? liveUrl,
    cdpPort,
    repoRoot,
    dataDir: local?.dataDir,
    user: local?.user,
  };
  for (const name of flowNames) {
    if (!(await runFlow(name, context))) failed++;
  }
} finally {
  await stopChrome(chrome);
  await stopServer(local?.server);
  if (local && failed > 0)
    await writeFile(join(evidenceDir, "server-output.log"), local.server.output());
  if (local) await rm(local.dataDir, { recursive: true, force: true });
}

console.log(
  failed === 0
    ? `drive: ${flowNames.length} flow(s) passed`
    : `drive: ${failed} of ${flowNames.length} flow(s) failed`,
);
process.exit(failed === 0 ? 0 : 1);
