import { waitFor } from "./cdp.mjs";
import { findFreePort, startServer, stopServer } from "./harness.mjs";
import { meterFor, startStandInOpenai } from "./stand-in-openai.mjs";

export const FAKE_KEY = "fake-verify-openai-key";
export const THEMES = ["light", "dark"];
export const CALL = {
  start: '[data-testid="call-start"]',
  status: '[data-testid="call-status"]',
  time: '[data-testid="call-time"]',
  mute: '[data-testid="call-mute"]',
  hangup: '[data-testid="call-hangup"]',
  length: '[data-testid="call-length"]',
  line: '[data-testid="call-line"]',
  audio: '[data-testid="call-audio"]',
};
const THEME_TOGGLE = 'header button[aria-label*="theme"]';

export const ASKING = "Allow the microphone to start the call";

export function assertTrue(condition, label, detail) {
  if (!condition) throw new Error(`${label}: ${JSON.stringify(detail)}`);
}

export function click(cdp, selector) {
  return cdp.clickOn(`document.querySelector(${JSON.stringify(selector)})`);
}

export function present(cdp, selector) {
  return cdp.evalExpr(`!!document.querySelector(${JSON.stringify(selector)})`);
}

export function textOf(cdp, selector) {
  return cdp.evalExpr(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ""`);
}

export function waitForPresent(cdp, selector, label, timeoutMs = 10000) {
  return waitFor(() => present(cdp, selector), { label, timeoutMs });
}

export function waitForStatus(cdp, wanted, timeoutMs = 15000) {
  return waitFor(async () => (await textOf(cdp, CALL.status)) === wanted, {
    label: `the call shows "${wanted}"`,
    timeoutMs,
  });
}

export function skipTime(cdp, ms) {
  return cdp.evalExpr(`void (callProbe.skippedMs += ${ms})`);
}

export async function ensureTheme(cdp, want) {
  const isWanted = `document.documentElement.classList.contains("dark") === ${want === "dark"}`;
  if (await cdp.evalExpr(isWanted)) return;
  await cdp.evalExpr(`document.querySelector(${JSON.stringify(THEME_TOGGLE)}).click()`);
  await waitFor(() => cdp.evalExpr(isWanted), { label: `theme switched to ${want}` });
}

function fillInput(name, value) {
  return `(() => {
    const el = document.querySelector('input[name="${name}"]');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
  })()`;
}

export async function signIn(cdp, base, user) {
  await cdp.navigate(`${base}/login`);
  await waitForPresent(cdp, 'input[name="username"]', "login form rendered");
  await cdp.evalExpr(fillInput("username", user.username));
  await cdp.evalExpr(fillInput("password", user.password));
  await cdp.evalExpr(`document.querySelector("form").requestSubmit()`);
  await waitFor(() => cdp.evalExpr(`location.pathname === "/"`), {
    label: "signed in, landed on /",
  });
}

export async function openTalk(cdp, base) {
  await cdp.navigate(`${base}/talk`);
  await waitForPresent(cdp, CALL.start, "the Call button is shown");
}

function installProbe() {
  const now = Date.now.bind(Date);
  const realFetch = window.fetch.bind(window);
  const probe = {
    skippedMs: 0,
    microphones: [],
    locks: [],
    replies: [],
    errors: [],
    stallGathering: false,
    hideAddresses: false,
    holdMicrophone: false,
    noMediaDevices: false,
    held: [],
    statuses: [],
    answerMicrophone: () => probe.held.pop().answer(),
    failMicrophone: (name) => probe.held.pop().fail(new DOMException("held", name)),
    peersWithHiddenAddresses: new Set(),
    showAddresses: () => {
      probe.hideAddresses = false;
      for (const peer of probe.peersWithHiddenAddresses) {
        peer.dispatchEvent(new Event("icecandidate"));
      }
    },
    openTracks: () =>
      probe.microphones
        .flatMap((entry) => entry.stream?.getTracks() ?? [])
        .filter((track) => track.readyState !== "ended").length,
  };
  window.callProbe = probe;
  window.addEventListener("error", (event) => probe.errors.push(String(event.message)));
  window.addEventListener("unhandledrejection", (event) => probe.errors.push(String(event.reason)));
  const peers = RTCPeerConnection.prototype;
  const gathering = Object.getOwnPropertyDescriptor(peers, "iceGatheringState");
  Object.defineProperty(peers, "iceGatheringState", {
    configurable: true,
    get() {
      return probe.stallGathering ? "gathering" : gathering.get.call(this);
    },
  });
  const description = Object.getOwnPropertyDescriptor(peers, "localDescription");
  Object.defineProperty(peers, "localDescription", {
    configurable: true,
    get() {
      const real = description.get.call(this);
      if (!probe.hideAddresses || !real) return real;
      probe.peersWithHiddenAddresses.add(this);
      return { type: real.type, sdp: real.sdp.replace(/a=candidate:.*\r\n/g, "") };
    },
  });
  Date.now = () => now() + probe.skippedMs;
  window.fetch = async (...args) => {
    const res = await realFetch(...args);
    probe.replies.push(
      res
        .clone()
        .text()
        .catch(() => ""),
    );
    return res;
  };

  function recordOpenTracksAfterTheAppHandledPagehide() {
    window.addEventListener("pagehide", () =>
      sessionStorage.setItem("openTracksAtPagehide", String(probe.openTracks())),
    );
  }

  new MutationObserver(() => {
    const status = document.querySelector('[data-testid="call-status"]')?.textContent;
    if (status && status !== probe.statuses.at(-1)) probe.statuses.push(status);
  }).observe(document, { subtree: true, childList: true, characterData: true });

  const devices = navigator.mediaDevices;
  if (devices) {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      get: () => (probe.noMediaDevices ? undefined : devices),
    });
    const getUserMedia = devices.getUserMedia.bind(devices);
    devices.getUserMedia = async (constraints) => {
      const entry = { constraints, pressed: navigator.userActivation.isActive, stream: null };
      probe.microphones.push(entry);
      setTimeout(recordOpenTracksAfterTheAppHandledPagehide);
      if (probe.holdMicrophone) {
        await new Promise((answer, fail) => probe.held.push({ answer, fail }));
      }
      entry.stream = await getUserMedia(constraints);
      return entry.stream;
    };
  }

  const { wakeLock } = navigator;
  if (wakeLock) {
    const request = wakeLock.request.bind(wakeLock);
    wakeLock.request = async (type) => {
      const entry = { type, lock: null };
      probe.locks.push(entry);
      entry.lock = await request(type);
      return entry.lock;
    };
  }
}

export async function withCallApp(context, key, body) {
  const { cdp, cdpPort, repoRoot, dataDir, user, browser, browserContextId, serverEnv } = context;
  const standIn = await startStandInOpenai(cdpPort);
  let server;
  let probe;
  try {
    const port = await findFreePort();
    const base = `http://127.0.0.1:${port}`;
    server = await startServer(repoRoot, dataDir, port, {
      OPENAI_API_KEY: key,
      OPENAI_BASE_URL: standIn.url,
      ...serverEnv,
    });
    probe = await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `window.meterFor = ${meterFor}; (${installProbe})();`,
    });
    const setMicrophone = (setting) =>
      browser.send("Browser.setPermission", {
        permission: { name: "microphone" },
        setting,
        origin: base,
        browserContextId,
      });
    await setMicrophone("granted");
    await cdp.send("Page.bringToFront");
    await signIn(cdp, base, user);
    await openTalk(cdp, base);
    await body({ base, standIn, setMicrophone });
  } finally {
    if (probe) await cdp.send("Page.removeScriptToEvaluateOnNewDocument", probe).catch(() => {});
    await stopServer(server);
    await standIn.close();
  }
}
