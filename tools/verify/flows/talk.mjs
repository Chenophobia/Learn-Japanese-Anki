import { CdpSession, sleep, waitFor } from "../lib/cdp.mjs";
import { findFreePort, openIsolatedTab, startServer, stopServer } from "../lib/harness.mjs";
import { startStandInClaude } from "../lib/stand-in-claude.mjs";
import { startStandInWhisper } from "../lib/stand-in-whisper.mjs";

const STARTER = '[data-testid="talk-starter"]';
const PARTNER_TURN = '[data-testid="talk-turn"][data-role="partner"]';
const USER_TURN = '[data-testid="talk-turn"][data-role="user"]';
const SEND = '[data-testid="talk-send"]';
const STOP = '[data-testid="talk-stop"]';
const NEW_TALK = '[data-testid="talk-new"]';
const INPUT = '[data-testid="talk-input"]';
const MIC = '[data-testid="talk-mic"]';
const ERROR = '[data-testid="talk-error"]';
const NOT_SET_UP = '[data-testid="talk-not-set-up"]';

function setReactValue(selector, value) {
  return `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
  })()`;
}

function countOf(selector) {
  return `document.querySelectorAll(${JSON.stringify(selector)}).length`;
}

function click(selector) {
  return `document.querySelector(${JSON.stringify(selector)}).click()`;
}

async function waitForCount(cdp, selector, atLeast, label) {
  return waitFor(async () => ((await cdp.evalExpr(countOf(selector))) >= atLeast ? true : null), {
    label,
  });
}

async function waitForStreamingDone(cdp, label) {
  await waitFor(() => cdp.evalExpr(`!document.querySelector(${JSON.stringify(STOP)})`), { label });
}

function centerOf(cdp, selector) {
  return cdp.evalExpr(`
    (() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) throw new Error("element not found for hold");
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()
  `);
}

function attrOf(cdp, selector, attr) {
  return cdp.evalExpr(
    `document.querySelector(${JSON.stringify(selector)})?.getAttribute(${JSON.stringify(attr)})`,
  );
}

function textOf(cdp, selector) {
  return cdp.evalExpr(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ""`);
}

async function startTalk(cdp, base, user, topic) {
  await signIn(cdp, base, user);
  await cdp.navigate(`${base}/talk`);
  await waitForCount(cdp, STARTER, 6, "six starters shown");
  await cdp.evalExpr(click(`[data-testid="talk-starter"][data-topic="${topic}"]`));
  await waitForCount(cdp, PARTNER_TURN, 1, "partner speaks first");
  await waitForStreamingDone(cdp, "the opening line finished streaming");
}

async function signIn(cdp, base, user) {
  await cdp.navigate(`${base}/login`);
  await waitFor(() => cdp.evalExpr(`!!document.querySelector('input[name="username"]')`), {
    label: "login form rendered",
  });
  await cdp.evalExpr(setReactValue('input[name="username"]', user.username));
  await cdp.evalExpr(setReactValue('input[name="password"]', user.password));
  await cdp.evalExpr(`document.querySelector("form").requestSubmit()`);
  await waitFor(async () => ((await cdp.evalExpr("location.pathname")) === "/" ? true : null), {
    label: "signed in, landed on /",
  });
}

async function assertHeaderFitsNarrow(cdp, log, shot, label) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 320,
    height: 800,
    deviceScaleFactor: 1,
    mobile: true,
  });
  const fit = await waitFor(
    () =>
      cdp.evalExpr(`
        (() => {
          const nav = document.querySelector("header nav");
          if (!nav) return null;
          return { scrollWidth: nav.scrollWidth, clientWidth: document.documentElement.clientWidth };
        })()
      `),
    { label: "header rendered at 320px" },
  );
  if (fit.scrollWidth > fit.clientWidth) {
    throw new Error(`header overflows at 320px: ${JSON.stringify(fit)}`);
  }
  const hasTalkLink = await cdp.evalExpr(`!!document.querySelector('header a[href="/talk"]')`);
  const hasThemeToggle = await cdp.evalExpr(
    `!!document.querySelector('button[aria-label*="theme"]')`,
  );
  const hasSignOut = await cdp.evalExpr(
    `!!document.querySelector('button[aria-label="Sign out"]')`,
  );
  if (!hasTalkLink || !hasThemeToggle || !hasSignOut) {
    throw new Error(
      `header missing an element at 320px: talk=${hasTalkLink} theme=${hasThemeToggle} signOut=${hasSignOut}`,
    );
  }
  await log(`step 1 (320px, ${label}): header fits on one line with Talk, theme toggle, Sign out`);
  await shot(`${label}-320px`);
  await cdp.send("Emulation.clearDeviceMetricsOverride", {});
}

async function assertNotSetUp(cdp, log, shot, repoRoot, dataDir, user) {
  const port = await findFreePort();
  const server = await startServer(repoRoot, dataDir, port, { ANTHROPIC_API_KEY: "" });
  try {
    const base = `http://127.0.0.1:${port}`;
    await signIn(cdp, base, user);
    await cdp.navigate(`${base}/talk`);
    await waitFor(() => cdp.evalExpr(`!!document.querySelector(${JSON.stringify(NOT_SET_UP)})`), {
      label: '"not set up" message shown',
    });
    const starterCount = await cdp.evalExpr(countOf(STARTER));
    if (starterCount !== 0) {
      throw new Error(`expected no starters when disabled, found ${starterCount}`);
    }
    await log(
      'step 10: with no ANTHROPIC_API_KEY, /talk shows the "not set up" message and no starters',
    );
    await shot("01-not-set-up-desktop");
    await assertHeaderFitsNarrow(cdp, log, shot, "01-not-set-up");
  } finally {
    await stopServer(server);
  }
}

async function assertTalkFlow(cdp, log, shot, repoRoot, dataDir, user) {
  const standIn = await startStandInClaude();
  const port = await findFreePort();
  const server = await startServer(repoRoot, dataDir, port, {
    ANTHROPIC_API_KEY: "fake-verify-key",
    ANTHROPIC_BASE_URL: standIn.url,
  });
  try {
    const base = `http://127.0.0.1:${port}`;
    await signIn(cdp, base, user);
    await cdp.navigate(`${base}/talk`);

    await waitForCount(cdp, STARTER, 6, "six starters shown");
    await log("step 2: six starters offered");
    await shot("02-starters-desktop");
    await assertHeaderFitsNarrow(cdp, log, shot, "02-starters");

    await cdp.evalExpr(click('[data-testid="talk-starter"][data-topic="restaurant"]'));
    await waitForCount(cdp, PARTNER_TURN, 1, "partner speaks first");
    await waitForStreamingDone(cdp, "the opening line finished streaming");
    await log("step 2: choosing a starter begins the talk and the partner speaks first");

    await cdp.evalExpr(setReactValue(INPUT, "こんにちは"));
    await cdp.evalExpr(click(SEND));
    await waitForCount(cdp, USER_TURN, 1, "the user's line appears at once");
    await waitForStreamingDone(cdp, "the first reply finished streaming");
    await log("step 3: the typed line appears at once and the partner's reply streams in");
    await shot("03-in-progress-desktop");
    await assertHeaderFitsNarrow(cdp, log, shot, "03-in-progress");

    await cdp.evalExpr(setReactValue(INPUT, "元気です、ありがとう"));
    await cdp.evalExpr(click(SEND));
    await waitFor(() => cdp.evalExpr(`!!document.querySelector(${JSON.stringify(STOP)})`), {
      label: "Stop button shown while a reply streams",
    });
    const partialBeforeStop = await waitFor(
      () =>
        cdp.evalExpr(`
          (() => {
            const turns = document.querySelectorAll(${JSON.stringify(PARTNER_TURN)});
            const text = turns[turns.length - 1]?.textContent ?? "";
            return text.length > 0 ? text : null;
          })()
        `),
      { label: "at least one delta arrived before stopping" },
    );
    await cdp.evalExpr(click(STOP));
    await waitForStreamingDone(cdp, "streaming stopped after clicking Stop");
    const partnerTurns = await cdp.evalExpr(`
      [...document.querySelectorAll(${JSON.stringify(PARTNER_TURN)})].map((el) => el.textContent)
    `);
    if (!partnerTurns.some((text) => text.startsWith(partialBeforeStop))) {
      throw new Error(
        `Stop should keep the partial reply "${partialBeforeStop}" (or an extension of it) as the final turn, found: ${JSON.stringify(partnerTurns)}`,
      );
    }
    await log("step 4: Stop ends the in-flight reply where it is");

    await cdp.evalExpr(click(NEW_TALK));
    await waitForCount(cdp, STARTER, 6, "New talk returns to the starters");
    await log("step 7: New talk clears the conversation and returns to the starters");
  } finally {
    await stopServer(server);
    await standIn.close();
  }
}

async function assertVoiceFlow(cdp, log, shot, repoRoot, dataDir, user, browser, browserContextId) {
  const claude = await startStandInClaude();
  const whisper = await startStandInWhisper();
  const port = await findFreePort();
  const server = await startServer(repoRoot, dataDir, port, {
    ANTHROPIC_API_KEY: "fake-verify-key",
    ANTHROPIC_BASE_URL: claude.url,
    WHISPER_URL: whisper.url,
  });
  try {
    const base = `http://127.0.0.1:${port}`;
    await browser.send("Browser.setPermission", {
      permission: { name: "microphone" },
      setting: "granted",
      origin: base,
      browserContextId,
    });
    await startTalk(cdp, base, user, "restaurant");

    const point = await centerOf(cdp, MIC);
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: point.x,
      y: point.y,
      button: "left",
      clickCount: 1,
    });
    await waitFor(
      async () => ((await attrOf(cdp, MIC, "data-recording")) === "true" ? true : null),
      {
        label: "the mic shows it is recording while held",
      },
    );
    const liveLabel = await textOf(cdp, MIC);
    if (!/\d/.test(liveLabel)) {
      throw new Error(`expected the live mic button to show elapsed seconds, found "${liveLabel}"`);
    }
    await log("step 1: holding the mic records and shows a live indicator with elapsed seconds");
    await shot("04-mic-recording");
    await sleep(1000);
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: point.x,
      y: point.y,
      button: "left",
      clickCount: 1,
    });

    await waitFor(async () => ((await textOf(cdp, MIC)).includes("Listening") ? true : null), {
      label: "the page shows a listening state while transcribing",
    });
    await log("step 3: releasing shows a short listening state while the clip is transcribed");
    await shot("05-mic-listening");

    await waitForCount(cdp, USER_TURN, 1, "the spoken line is added as the user's line");
    const spoken = await textOf(cdp, USER_TURN);
    if (!spoken.includes(whisper.text)) {
      throw new Error(`expected the spoken line "${whisper.text}", found "${spoken}"`);
    }
    await waitForCount(cdp, PARTNER_TURN, 2, "the partner replies to the spoken line");
    await waitForStreamingDone(cdp, "the reply to the spoken line finished streaming");
    await log("step 2: the transcribed line is sent to the partner and the partner replies");
    await shot("06-mic-sent");
  } finally {
    await stopServer(server);
    await whisper.close();
    await claude.close();
  }
}

async function assertMicRefused(
  cdp,
  log,
  shot,
  repoRoot,
  dataDir,
  user,
  browser,
  browserContextId,
) {
  const claude = await startStandInClaude();
  const whisper = await startStandInWhisper();
  const port = await findFreePort();
  const server = await startServer(repoRoot, dataDir, port, {
    ANTHROPIC_API_KEY: "fake-verify-key",
    ANTHROPIC_BASE_URL: claude.url,
    WHISPER_URL: whisper.url,
  });
  try {
    const base = `http://127.0.0.1:${port}`;
    await browser.send("Browser.setPermission", {
      permission: { name: "microphone" },
      setting: "denied",
      origin: base,
      browserContextId,
    });
    await startTalk(cdp, base, user, "free");

    await cdp.clickOn(`document.querySelector(${JSON.stringify(MIC)})`);
    await waitFor(
      async () => ((await textOf(cdp, ERROR)).toLowerCase().includes("microphone") ? true : null),
      { label: "a one-line microphone error is shown when permission is refused" },
    );
    await log("step 7: a refused microphone shows a one-line message");
    await shot("07-mic-refused");

    await cdp.evalExpr(setReactValue(INPUT, "こんにちは"));
    const sendDisabled = await cdp.evalExpr(
      `document.querySelector(${JSON.stringify(SEND)})?.disabled ?? true`,
    );
    if (sendDisabled) throw new Error("Send should be usable after a refused microphone");
    await log("step 7: typing still works after the microphone is refused");
  } finally {
    await stopServer(server);
    await whisper.close();
    await claude.close();
  }
}

export async function run({ cdp, log, shot, cdpPort, repoRoot, dataDir, user }) {
  await assertTalkFlow(cdp, log, shot, repoRoot, dataDir, user);

  const voiceTab = await openIsolatedTab(cdpPort, CdpSession);
  const voiceCdp = new CdpSession(voiceTab.webSocketDebuggerUrl);
  await voiceCdp.connect();
  await voiceCdp.send("Page.enable");
  await voiceCdp.send("Runtime.enable");
  try {
    await assertVoiceFlow(
      voiceCdp,
      log,
      shot,
      repoRoot,
      dataDir,
      user,
      voiceTab.browser,
      voiceTab.browserContextId,
    );
  } finally {
    voiceCdp.close();
    await voiceTab.close();
  }

  const notSetUpTab = await openIsolatedTab(cdpPort, CdpSession);
  const notSetUpCdp = new CdpSession(notSetUpTab.webSocketDebuggerUrl);
  await notSetUpCdp.connect();
  await notSetUpCdp.send("Page.enable");
  await notSetUpCdp.send("Runtime.enable");
  try {
    await assertNotSetUp(notSetUpCdp, log, shot, repoRoot, dataDir, user);
  } finally {
    notSetUpCdp.close();
    await notSetUpTab.close();
  }

  const refusedTab = await openIsolatedTab(cdpPort, CdpSession);
  const refusedCdp = new CdpSession(refusedTab.webSocketDebuggerUrl);
  await refusedCdp.connect();
  await refusedCdp.send("Page.enable");
  await refusedCdp.send("Runtime.enable");
  try {
    await assertMicRefused(
      refusedCdp,
      log,
      shot,
      repoRoot,
      dataDir,
      user,
      refusedTab.browser,
      refusedTab.browserContextId,
    );
  } finally {
    refusedCdp.close();
    await refusedTab.close();
  }
}
