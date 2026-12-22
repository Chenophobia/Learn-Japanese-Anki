import { CdpSession, sleep, waitFor } from "../lib/cdp.mjs";
import {
  clearDevice,
  DEVICES,
  fitsScreen,
  insetsFor,
  onScreen,
  setDevice,
  touchTargetOk,
} from "../lib/devices.mjs";
import { findFreePort, openIsolatedTab, startServer, stopServer } from "../lib/harness.mjs";
import { startStandInClaude } from "../lib/stand-in-claude.mjs";
import { startStandInVoicevox } from "../lib/stand-in-voicevox.mjs";
import { startStandInWhisper } from "../lib/stand-in-whisper.mjs";

const REQUIRED_SIZES = new Set([
  "320x568",
  "375x667",
  "390x844",
  "844x390",
  "820x1180",
  "1180x820",
]);
const TALK_DEVICES = DEVICES.filter((device) =>
  REQUIRED_SIZES.has(`${device.width}x${device.height}`),
);
const SHOT_SIZES = new Set(["390x844", "844x390", "820x1180", "1180x820"]);
const THEMES = ["light", "dark"];
const USER_LINES = ["こんにちは", "元気です", "ありがとう"];

const STARTER = '[data-testid="talk-starter"]';
const PARTNER_TURN = '[data-testid="talk-turn"][data-role="partner"]';
const USER_TURN = '[data-testid="talk-turn"][data-role="user"]';
const LOG = '[data-testid="talk-log"]';
const INPUT = '[data-testid="talk-input"]';
const MIC = '[data-testid="talk-mic"]';
const SEND = '[data-testid="talk-send"]';
const END_REVIEW = '[data-testid="talk-end-review"]';
const NEW_TALK = '[data-testid="talk-new"]';
const REVIEW_ENCOURAGEMENT = '[data-testid="talk-review-encouragement"]';
const THEME_SEL = 'header button[aria-label*="theme"]';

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

function elementExpr(selector) {
  return `document.querySelector(${JSON.stringify(selector)})`;
}

function click(cdp, selector) {
  return cdp.clickOn(elementExpr(selector));
}

function present(cdp, selector) {
  return cdp.evalExpr(`!!document.querySelector(${JSON.stringify(selector)})`);
}

function textOf(cdp, selector) {
  return cdp.evalExpr(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ""`);
}

function attrOf(cdp, selector, attr) {
  return cdp.evalExpr(
    `document.querySelector(${JSON.stringify(selector)})?.getAttribute(${JSON.stringify(attr)})`,
  );
}

function rectOf(cdp, selector) {
  return cdp.evalExpr(`
    (() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    })()
  `);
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

async function waitForCount(cdp, selector, atLeast, label) {
  return waitFor(async () => ((await cdp.evalExpr(countOf(selector))) >= atLeast ? true : null), {
    label,
  });
}

async function waitForStreamingDone(cdp, label) {
  await waitFor(() => cdp.evalExpr(`!document.querySelector('[data-testid="talk-stop"]')`), {
    label,
  });
}

function must(result, label) {
  if (!result.ok) throw new Error(`${label}: ${JSON.stringify(result.detail)}`);
}

function assertTrue(condition, label, detail) {
  if (!condition) throw new Error(`${label}: ${JSON.stringify(detail)}`);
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

function isDark(cdp) {
  return cdp.evalExpr(`document.documentElement.classList.contains("dark")`);
}

async function ensureTheme(cdp, want) {
  if ((await isDark(cdp)) === (want === "dark")) return;
  await click(cdp, THEME_SEL);
  await waitFor(async () => ((await isDark(cdp)) === (want === "dark") ? true : null), {
    label: `theme switched to ${want}`,
  });
}

async function goToTalk(cdp, base) {
  await cdp.navigate(`${base}/talk`);
  await waitForCount(cdp, STARTER, 6, "six starters shown");
}

async function assertStartersReachable(cdp, device, log) {
  assertTrue(await present(cdp, STARTER), "no starter rendered");
  must(
    await fitsScreen(cdp, device.width),
    `starters page wider than the screen at ${device.label}`,
  );
  const lastOnScreenAfterScroll = await cdp.evalExpr(`
    (() => {
      const stars = [...document.querySelectorAll(${JSON.stringify(STARTER)})];
      const last = stars[stars.length - 1];
      const scrolled = [];
      let node = last;
      while (node && node !== document.body) {
        if (node.scrollHeight > node.clientHeight + 1) {
          scrolled.push(node);
          node.scrollTop = node.scrollHeight;
        }
        node = node.parentElement;
      }
      const r = last.getBoundingClientRect();
      const reachable = r.bottom >= -0.5 && r.top <= ${device.height} + 0.5;
      for (const el of scrolled) el.scrollTop = 0;
      return reachable;
    })()
  `);
  assertTrue(lastOnScreenAfterScroll, "the last starter is not reachable by scrolling");
  await log(
    `step 2 (${device.label}): every starter fits or is reachable by scrolling, page not wider than the screen`,
  );
}

async function buildSixLineTalk(cdp) {
  await click(cdp, '[data-testid="talk-starter"][data-topic="restaurant"]');
  await waitForCount(cdp, PARTNER_TURN, 1, "partner speaks first");
  await waitForStreamingDone(cdp, "the opening line finished streaming");
  for (const line of USER_LINES) {
    await cdp.evalExpr(setReactValue(INPUT, line));
    await click(cdp, SEND);
    await waitForStreamingDone(cdp, `reply to "${line}" finished streaming`);
  }
  const partners = await cdp.evalExpr(countOf(PARTNER_TURN));
  const users = await cdp.evalExpr(countOf(USER_TURN));
  assertTrue(partners + users >= 6, "fewer than six lines after three round-trips", {
    partners,
    users,
  });
}

async function assertFooterPinned(cdp, device, log) {
  const insets = insetsFor(device);
  const bottomInset = insets.bottom ?? 0;
  for (const selector of [INPUT, MIC, SEND]) {
    const rect = await rectOf(cdp, selector);
    assertTrue(rect !== null, `missing ${selector} while a talk is in progress`);
    must(
      await onScreen(cdp, selector, device.width, device.height),
      `${selector} not fully on screen at ${device.label}`,
    );
    const gap = device.height - bottomInset - rect.bottom;
    assertTrue(
      gap >= -0.5 && gap <= 16.5,
      `${selector} is not within 16px of the bottom edge plus safe area at ${device.label}`,
      { gap, rect, bottomInset },
    );
  }
  await log(
    `step 1 (${device.label}): input, Hold to talk and Send sit within 16px of the bottom edge`,
  );
}

function rectsOverlap(a, b) {
  return !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
}

async function assertComposerTouchTargets(cdp, device, log) {
  const rects = [];
  for (const selector of [INPUT, MIC, SEND]) {
    must(await touchTargetOk(cdp, selector), `${selector} is under 44x44 at ${device.label}`);
    rects.push({ selector, rect: await rectOf(cdp, selector) });
  }
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      assertTrue(
        !rectsOverlap(rects[i].rect, rects[j].rect),
        `${rects[i].selector} overlaps ${rects[j].selector} at ${device.label}`,
        { a: rects[i], b: rects[j] },
      );
    }
  }
  await log(
    `step 4 (${device.label}): the text box, Hold to talk and Send are each at least 44x44 and never overlap`,
  );
}

async function assertPlaceholderFits(cdp, device, log) {
  if (device.width < 375) return;
  const measure = await cdp.evalExpr(`
    (() => {
      const el = document.querySelector(${JSON.stringify(INPUT)});
      const style = getComputedStyle(el);
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      ctx.font = \`\${style.fontStyle} \${style.fontVariant} \${style.fontWeight} \${style.fontSize} \${style.fontFamily}\`;
      const textWidth = ctx.measureText(el.placeholder).width;
      const paddingX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      return { textWidth, available: el.clientWidth - paddingX, placeholder: el.placeholder };
    })()
  `);
  assertTrue(
    measure.textWidth <= measure.available + 1,
    `the text box placeholder "${measure.placeholder}" needs ${measure.textWidth}px but only ${measure.available}px is available at ${device.width}px`,
    measure,
  );
  await log(`step 3 (${device.width}px): the text box shows its whole placeholder`);
}

async function assertLogFillsAndScrolls(cdp, device, log) {
  const metrics = await cdp.evalExpr(`
    (() => {
      const el = document.querySelector(${JSON.stringify(LOG)});
      return { scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, scrollTop: el.scrollTop };
    })()
  `);
  const atBottom = metrics.scrollTop + metrics.clientHeight >= metrics.scrollHeight - 2;
  assertTrue(atBottom, "the newest line is not in view after it arrived", metrics);
  const overflows = metrics.scrollHeight > metrics.clientHeight + 1;
  await log(
    overflows
      ? `step 1 (${device.label}): the talk overflows its own box and scrolls, newest line in view`
      : `step 1 (${device.label}): the talk fits its box without needing to scroll, newest line in view`,
  );
}

async function assertInputFontSize(cdp, log) {
  const fontSize = await cdp.evalExpr(
    `parseFloat(getComputedStyle(document.querySelector(${JSON.stringify(INPUT)})).fontSize)`,
  );
  assertTrue(fontSize >= 16, "the text box font is under 16px, iOS will zoom on focus", {
    fontSize,
  });
  await log(`step 3: the text box font is ${fontSize}px, at least 16px`);
}

async function assertTitleRowFits(cdp, device, log) {
  if (device.width > 375) return;
  must(
    await fitsScreen(cdp, device.width),
    `title row forces the page wider than ${device.width}px`,
  );
  for (const selector of [END_REVIEW, NEW_TALK]) {
    if (!(await present(cdp, selector))) continue;
    must(
      await touchTargetOk(cdp, selector),
      `${selector} is under the 44px touch floor at ${device.width}px`,
    );
  }
  await log(
    `step 6 (${device.width}px): the title row fits with End and review / New talk at 44px`,
  );
}

async function assertReviewReadable(cdp, device, log, shot, theme) {
  await click(cdp, END_REVIEW);
  await waitForCount(cdp, REVIEW_ENCOURAGEMENT, 1, "the review's encouragement line appears");
  must(await fitsScreen(cdp, device.width), `review panel forces side scroll at ${device.label}`);
  const encouragement = await textOf(cdp, REVIEW_ENCOURAGEMENT);
  assertTrue(encouragement.length > 0, "review encouragement is empty or missing");
  await log(`step 7 (${device.label}): the review is readable with no side scroll`);
  if (theme === "light" && SHOT_SIZES.has(`${device.width}x${device.height}`)) {
    await shot(`${device.label}-review`);
  }
}

async function maybeShotSixLines(device, shot, theme) {
  if (theme !== "light" || !SHOT_SIZES.has(`${device.width}x${device.height}`)) return;
  await shot(`${device.label}-six-lines`);
}

async function runDeviceCheck(cdp, base, device, theme, log, shot) {
  await setDevice(cdp, { width: device.width, height: device.height, insets: insetsFor(device) });
  await goToTalk(cdp, base);
  await assertStartersReachable(cdp, device, log);

  await buildSixLineTalk(cdp);
  await assertFooterPinned(cdp, device, log);
  await assertComposerTouchTargets(cdp, device, log);
  await assertPlaceholderFits(cdp, device, log);
  await assertLogFillsAndScrolls(cdp, device, log);
  await assertInputFontSize(cdp, log);
  await assertTitleRowFits(cdp, device, log);
  await maybeShotSixLines(device, shot, theme);

  await assertReviewReadable(cdp, device, log, shot, theme);
  await clearDevice(cdp);
}

async function assertMicHoldSurvivesDrift(cdp, base, user, browser, browserContextId, log, shot) {
  const device = { width: 390, height: 844, label: "iphone-12-portrait", landscape: false };
  await browser.send("Browser.setPermission", {
    permission: { name: "microphone" },
    setting: "granted",
    origin: base,
    browserContextId,
  });
  await signIn(cdp, base, user);
  await setDevice(cdp, { width: device.width, height: device.height, insets: insetsFor(device) });
  await goToTalk(cdp, base);
  await click(cdp, '[data-testid="talk-starter"][data-topic="free"]');
  await waitForCount(cdp, PARTNER_TURN, 1, "partner speaks first");
  await waitForStreamingDone(cdp, "the opening line finished streaming");

  const point = await centerOf(cdp, MIC);
  const micRectBefore = await rectOf(cdp, MIC);
  const sendRectBefore = await rectOf(cdp, SEND);

  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: point.x,
    y: point.y,
    button: "left",
    clickCount: 1,
  });
  await waitFor(async () => ((await attrOf(cdp, MIC, "data-recording")) === "true" ? true : null), {
    label: "the mic shows it is recording while held",
  });

  const drifts = [
    { dx: 30, dy: 0 },
    { dx: -30, dy: 20 },
    { dx: 0, dy: -30 },
    { dx: 15, dy: 15 },
  ];
  for (const drift of drifts) {
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: point.x + drift.dx,
      y: point.y + drift.dy,
    });
    const recording = await attrOf(cdp, MIC, "data-recording");
    assertTrue(recording === "true", "recording stopped after a drift within 30px", drift);
  }
  await log("step 5: moving up to 30px in any direction while holding keeps recording");

  const micRectDuring = await rectOf(cdp, MIC);
  const sendRectDuring = await rectOf(cdp, SEND);
  assertTrue(
    micRectBefore.width === micRectDuring.width &&
      micRectBefore.height === micRectDuring.height &&
      micRectBefore.left === micRectDuring.left,
    "the mic button moved or resized while recording",
    { micRectBefore, micRectDuring },
  );
  assertTrue(
    sendRectBefore.left === sendRectDuring.left && sendRectBefore.width === sendRectDuring.width,
    "Send moved or resized while the mic was recording",
    { sendRectBefore, sendRectDuring },
  );
  await log("step 4: holding Hold to talk changes neither the row's nor the button's width");
  await shot("mic-recording-390x844");

  const selectionAndMenuPrevented = await cdp.evalExpr(`
    (() => {
      const el = document.querySelector(${JSON.stringify(MIC)});
      const context = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
      const select = new Event("selectstart", { bubbles: true, cancelable: true });
      el.dispatchEvent(context);
      el.dispatchEvent(select);
      return { context: context.defaultPrevented, select: select.defaultPrevented };
    })()
  `);
  assertTrue(selectionAndMenuPrevented.context, "contextmenu was not prevented on the mic button");
  assertTrue(selectionAndMenuPrevented.select, "selectstart was not prevented on the mic button");
  await log("step 5: the mic button ignores contextmenu and selectstart");

  await sleep(1000);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: point.x + drifts[drifts.length - 1].dx,
    y: point.y + drifts[drifts.length - 1].dy,
    button: "left",
    clickCount: 1,
  });
  await waitForCount(cdp, USER_TURN, 1, "the spoken line is added as the user's line");
  await waitForCount(cdp, PARTNER_TURN, 2, "the partner replies to the spoken line");
  await waitForStreamingDone(cdp, "the reply to the spoken line finished streaming");
  await log("step 5: letting go sends the clip and the stand-in's text appears as the user's line");
}

async function shotMicRecordingAt(cdp, base, user, browser, browserContextId, shot, device) {
  await browser.send("Browser.setPermission", {
    permission: { name: "microphone" },
    setting: "granted",
    origin: base,
    browserContextId,
  });
  await signIn(cdp, base, user);
  await setDevice(cdp, { width: device.width, height: device.height, insets: insetsFor(device) });
  await goToTalk(cdp, base);
  await click(cdp, '[data-testid="talk-starter"][data-topic="free"]');
  await waitForCount(cdp, PARTNER_TURN, 1, "partner speaks first");
  await waitForStreamingDone(cdp, "the opening line finished streaming");

  const point = await centerOf(cdp, MIC);
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: point.x,
    y: point.y,
    button: "left",
    clickCount: 1,
  });
  await waitFor(async () => ((await attrOf(cdp, MIC, "data-recording")) === "true" ? true : null), {
    label: "the mic shows it is recording while held",
  });
  await shot(`mic-recording-${device.width}x${device.height}`);
  await sleep(1000);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: point.x,
    y: point.y,
    button: "left",
    clickCount: 1,
  });
  await waitForCount(cdp, USER_TURN, 1, "the spoken line is added as the user's line");
  await waitForCount(cdp, PARTNER_TURN, 2, "the partner replies to the spoken line");
  await waitForStreamingDone(cdp, "the reply to the spoken line finished streaming");
}

async function runIsolated(cdpPort, body) {
  const tab = await openIsolatedTab(cdpPort, CdpSession);
  const freshCdp = new CdpSession(tab.webSocketDebuggerUrl);
  await freshCdp.connect();
  await freshCdp.send("Page.enable");
  await freshCdp.send("Runtime.enable");
  try {
    await body(freshCdp, tab.browser, tab.browserContextId);
  } finally {
    freshCdp.close();
    await tab.close();
  }
}

export async function run({ cdp, log, shot, cdpPort, repoRoot, dataDir, user }) {
  const claude = await startStandInClaude();
  const voicevox = await startStandInVoicevox();
  const whisper = await startStandInWhisper();
  const port = await findFreePort();
  const server = await startServer(repoRoot, dataDir, port, {
    ANTHROPIC_API_KEY: "fake-verify-key",
    ANTHROPIC_BASE_URL: claude.url,
    VOICEVOX_URL: voicevox.url,
    VOICEVOX_SPEAKER: String(voicevox.speakerId),
    WHISPER_URL: whisper.url,
  });
  try {
    const base = `http://127.0.0.1:${port}`;
    await log(
      "no real Claude, Whisper or VOICEVOX was called: this flow drives stand-in HTTP servers that impersonate all three",
    );
    await signIn(cdp, base, user);

    for (const theme of THEMES) {
      await cdp.navigate(`${base}/`);
      await ensureTheme(cdp, theme);
      for (const device of TALK_DEVICES) {
        await runDeviceCheck(cdp, base, device, theme, log, shot);
      }
    }

    await runIsolated(cdpPort, (freshCdp, browser, browserContextId) =>
      assertMicHoldSurvivesDrift(freshCdp, base, user, browser, browserContextId, log, shot),
    );
    await runIsolated(cdpPort, (freshCdp, browser, browserContextId) =>
      shotMicRecordingAt(freshCdp, base, user, browser, browserContextId, shot, {
        width: 375,
        height: 667,
        label: "iphone-8-portrait",
      }),
    );
  } finally {
    await stopServer(server);
    await whisper.close();
    await voicevox.close();
    await claude.close();
  }
}
