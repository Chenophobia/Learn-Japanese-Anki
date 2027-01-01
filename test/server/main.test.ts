import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { clientFixture } from "./http/serve.ts";

async function isFree(port: number): Promise<boolean> {
  const probe = createServer();
  probe.listen(port);
  const free = await once(probe, "listening").then(
    () => true,
    () => false,
  );
  if (free) await new Promise((done) => probe.close(done));
  return free;
}

async function freePort(): Promise<number> {
  for (let port = 7669; port >= 7660; port--) {
    if (await isFree(port)) return port;
  }
  throw new Error("no free port from 7660 to 7669");
}

async function checkSharedPort(host: string | undefined) {
  const port = await freePort();
  const dataDir = mkdtempSync(join(tmpdir(), "data-"));
  const clientDir = clientFixture();
  const settings = { PORT: String(port), METRICS_PORT: String(port), HOST: host };
  const child = spawn(process.execPath, ["--experimental-strip-types", "src/server/main.ts"], {
    env: { ...process.env, ...settings, DATA_DIR: dataDir, CLIENT_DIR: clientDir },
  });
  const closed = once(child, "close");
  let log = "";
  try {
    const started = new Promise<void>((done) => {
      for (const stream of [child.stdout, child.stderr]) {
        stream.on("data", (chunk) => {
          log += String(chunk);
          if (log.includes("learn-japanese on")) done();
        });
      }
    });
    const timeout = AbortSignal.timeout(15_000);
    await Promise.race([started, closed, once(timeout, "abort")]);
    assert.ok(log.includes("learn-japanese on") && child.exitCode === null, log);
    const base = `http://127.0.0.1:${port}`;
    const metrics = await fetch(`${base}/metrics`, { redirect: "manual" });
    assert.equal((await metrics.text()).includes("app_requests_total"), false, log);
    assert.equal((await fetch(`${base}/login`)).status, 200, log);
    assert.ok(log.includes("METRICS_PORT"), log);
  } finally {
    child.kill();
    await closed;
    rmSync(dataDir, { recursive: true, force: true });
    rmSync(clientDir, { recursive: true, force: true });
  }
}

describe("METRICS_PORT set to the app's own port", () => {
  it("leaves the port to the app with HOST unset", () => checkSharedPort(undefined));

  it("leaves the port to the app with HOST set", () => checkSharedPort("127.0.0.1"));
});
