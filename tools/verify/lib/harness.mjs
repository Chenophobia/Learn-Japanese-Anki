import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sleep, waitForHttp } from "./cdp.mjs";

function encodeWav(sampleRate, seconds) {
  const sampleCount = sampleRate * seconds;
  const dataSize = sampleCount * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8, "ascii");
  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < sampleCount; i++) {
    const sample = Math.round(Math.sin((2 * Math.PI * 220 * i) / sampleRate) * 1200);
    buffer.writeInt16LE(sample, 44 + i * 2);
  }
  return buffer;
}

const CHROME_BIN =
  process.env.CHROME_BIN ??
  (process.platform === "darwin"
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    : "/usr/bin/google-chrome");
const LINUX_FLAGS = process.platform === "linux" ? ["--no-sandbox", "--disable-dev-shm-usage"] : [];
const RESERVED_PORTS = new Set([3000, 3001, 3002, 4400]);

export const VERIFY_USER = { username: "verify-user", password: "verify-pass-123" };

export async function findFreePort() {
  for (;;) {
    const port = await new Promise((resolve, reject) => {
      const srv = createServer();
      srv.unref();
      srv.on("error", reject);
      srv.listen(0, "127.0.0.1", () => {
        const { port: picked } = srv.address();
        srv.close(() => resolve(picked));
      });
    });
    if (!RESERVED_PORTS.has(port)) return port;
  }
}

export function buildClient(repoRoot) {
  const result = spawnSync("npm", ["run", "--silent", "build"], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  if (result.status !== 0)
    throw new Error(`npm run build failed:\n${result.stdout}${result.stderr}`);
}

export async function makeDataDir() {
  return mkdtemp(join(tmpdir(), "learn-japanese-verify-"));
}

export function runScript(repoRoot, dataDir, script, env) {
  const result = spawnSync("npm", ["run", "--silent", script], {
    cwd: repoRoot,
    encoding: "utf8",
    env: { ...process.env, DATA_DIR: dataDir, ...env },
  });
  return { code: result.status, output: `${result.stdout}${result.stderr}` };
}

export function createVerifyUser(repoRoot, dataDir) {
  const result = runScript(repoRoot, dataDir, "create-user", {
    CREATE_USER_USERNAME: VERIFY_USER.username,
    CREATE_USER_PASSWORD: VERIFY_USER.password,
  });
  if (!result.output.includes(`Created user "${VERIFY_USER.username}"`)) {
    throw new Error(`create-user did not create the verify user:\n${result.output}`);
  }
}

export async function startServer(repoRoot, dataDir, port, extraEnv = {}) {
  const proc = spawn(process.execPath, ["--experimental-strip-types", "src/server/main.ts"], {
    cwd: repoRoot,
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DATA_DIR: dataDir, ...extraEnv },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  proc.stdout.on("data", (d) => {
    out += d;
  });
  proc.stderr.on("data", (d) => {
    out += d;
  });
  try {
    await waitForHttp(`http://127.0.0.1:${port}/site.webmanifest`, 15000);
  } catch (err) {
    proc.kill();
    throw new Error(`server on port ${port} never answered: ${err.message}\n${out}`);
  }
  return { proc, output: () => out };
}

export async function stopServer(handle) {
  if (!handle) return;
  const exited = new Promise((resolve) => handle.proc.once("exit", resolve));
  handle.proc.kill();
  await Promise.race([exited, sleep(2000)]);
}

async function launchChrome(cdpPort) {
  const userDataDir = await mkdtemp(join(tmpdir(), "learn-japanese-chrome-"));
  const fakeAudioPath = join(userDataDir, "fake-audio.wav");
  await writeFile(fakeAudioPath, encodeWav(16000, 3));
  const proc = spawn(
    CHROME_BIN,
    [
      "--headless=new",
      ...LINUX_FLAGS,
      "--disable-gpu",
      "--mute-audio",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--hide-scrollbars",
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${fakeAudioPath}`,
      `--remote-debugging-port=${cdpPort}`,
      "--remote-debugging-address=127.0.0.1",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  let spawnError = "";
  proc.on("error", (err) => {
    spawnError = ` (${err.message})`;
  });
  try {
    await waitForHttp(`http://127.0.0.1:${cdpPort}/json/version`, 15000);
  } catch (err) {
    proc.kill();
    await rm(userDataDir, { recursive: true, force: true });
    throw new Error(
      `chrome devtools on port ${cdpPort} never answered: ${err.message}${spawnError}`,
    );
  }
  return { proc, userDataDir };
}

export async function startChrome(cdpPort) {
  try {
    return await launchChrome(cdpPort);
  } catch (err) {
    console.error(`chrome did not start, retrying once: ${err.message}`);
    return launchChrome(cdpPort);
  }
}

export async function stopChrome(handle) {
  if (!handle) return;
  const exited = new Promise((resolve) => handle.proc.once("exit", resolve));
  handle.proc.kill();
  await Promise.race([exited, sleep(2000)]);
  try {
    await rm(handle.userDataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch (err) {
    console.error(`warning: could not remove chrome profile ${handle.userDataDir}: ${err.message}`);
  }
}

export async function openIsolatedTab(cdpPort, CdpSession) {
  const version = await (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).json();
  const browser = new CdpSession(version.webSocketDebuggerUrl);
  await browser.connect();
  const { browserContextId } = await browser.send("Target.createBrowserContext", {
    disposeOnDetach: false,
  });
  const { targetId } = await browser.send("Target.createTarget", {
    url: "about:blank",
    browserContextId,
  });
  const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
  const page = targets.find((t) => t.id === targetId);
  if (!page) throw new Error(`new tab ${targetId} not listed by chrome`);
  const close = async () => {
    await browser.send("Target.disposeBrowserContext", { browserContextId }).catch(() => {});
    browser.close();
  };
  return { webSocketDebuggerUrl: page.webSocketDebuggerUrl, browser, browserContextId, close };
}
