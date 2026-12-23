import {
  ASKING,
  assertTrue,
  CALL,
  click,
  ensureTheme,
  FAKE_KEY,
  skipTime,
  THEMES,
  waitForPresent,
  waitForStatus,
  withCallApp,
} from "../lib/call.mjs";
import { sleep } from "../lib/cdp.mjs";
import { clearDevice, DEVICES, fitsScreen, insetsFor, setDevice } from "../lib/devices.mjs";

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
const MIN_TARGET = 43.5;
const THEME_FADE_MS = 200;

function measureItems() {
  const isShown = (el) => {
    const insideClosedMenu = el.closest("details:not([open])") && el.tagName !== "SUMMARY";
    return !insideClosedMenu && el.getBoundingClientRect().width > 0;
  };
  const measure = (el, kind) => {
    const { left, top, right, bottom, width, height } = el.getBoundingClientRect();
    const hit = document.elementFromPoint(left + width / 2, top + height / 2);
    const name = el.dataset.testid ?? el.getAttribute("aria-label") ?? el.textContent;
    const inMain = !!el.closest("main");
    return { kind, name, inMain, left, top, right, bottom, width, height, hit: el.contains(hit) };
  };
  const shown = (selector, kind) =>
    [...document.querySelectorAll(selector)].filter(isShown).map((el) => measure(el, kind));
  return [
    ...shown("header a, header button, header summary, main button", "control"),
    ...shown("main h1, main p", "text"),
  ];
}

function overlap(a, b) {
  return (
    a.left < b.right - 0.5 &&
    b.left < a.right - 0.5 &&
    a.top < b.bottom - 0.5 &&
    b.top < a.bottom - 0.5
  );
}

function assertOnScreen(item, device, where) {
  const insets = insetsFor(device);
  const lowest = device.height - (item.inMain ? (insets.bottom ?? 0) : 0);
  const ok =
    item.left >= (insets.left ?? 0) - 0.5 &&
    item.right <= device.width - (insets.right ?? 0) + 0.5 &&
    item.top >= -0.5 &&
    item.bottom <= lowest + 0.5;
  assertTrue(ok, `${item.name} is not fully on screen ${where}`, item);
}

async function assertLayout(cdp, device, required, where) {
  const fit = await fitsScreen(cdp, device.width);
  assertTrue(fit.ok, `the page is wider than the screen ${where}`, fit.detail);

  const items = await cdp.evalExpr(`(${measureItems})()`);
  for (const selector of required) {
    const found = items.some((item) => selector === `[data-testid="${item.name}"]`);
    assertTrue(found, `${selector} is missing ${where}`, items);
  }
  for (const item of items) {
    assertOnScreen(item, device, where);
    if (item.kind === "text") continue;
    const bigEnough = item.width >= MIN_TARGET && item.height >= MIN_TARGET;
    assertTrue(bigEnough, `${item.name} is under 44x44 ${where}`, item);
    assertTrue(item.hit, `${item.name} is covered ${where}`, item);
  }
  for (const [index, a] of items.entries()) {
    for (const b of items.slice(index + 1)) {
      assertTrue(!overlap(a, b), `${a.name} overlaps ${b.name} ${where}`, { a, b });
    }
  }
}

async function checkEverySize({ cdp, log, shot }, stateName, required, beforeEach) {
  for (const theme of THEMES) {
    await ensureTheme(cdp, theme);
    for (const device of TALK_DEVICES) {
      await beforeEach?.();
      await setDevice(cdp, {
        width: device.width,
        height: device.height,
        insets: insetsFor(device),
      });
      await sleep(THEME_FADE_MS);
      const size = `${device.width}x${device.height}`;
      await assertLayout(cdp, device, required, `at ${size}, ${theme}, ${stateName}`);
      await shot(`${stateName}-${size}-${theme}`);
    }
  }
  await clearDevice(cdp);
  await log(
    `done-check 10 (${stateName}): fits at ${TALK_DEVICES.length} sizes in both themes, every control at least 44x44, nothing overlaps`,
  );
}

async function checkMicrophoneLines(context) {
  const { cdp } = context;
  const press = async () => {
    await cdp.evalExpr("void (callProbe.holdMicrophone = true)");
    await click(cdp, CALL.start);
    await waitForStatus(cdp, ASKING, 1000);
  };
  const ended = async (stateName) => {
    await waitForPresent(cdp, CALL.line, `the ${stateName} line`);
    await checkEverySize(context, stateName, [CALL.start, CALL.line]);
  };

  await press();
  await checkEverySize(context, "asking", [CALL.status, CALL.time, CALL.mute, CALL.hangup]);
  await skipTime(cdp, 60_000);
  await ended("unanswered");

  for (const [name, stateName] of [
    ["NotAllowedError", "refused"],
    ["NotFoundError", "not-found"],
    ["NotReadableError", "in-use"],
    ["AbortError", "not-started"],
  ]) {
    await press();
    await cdp.evalExpr(`callProbe.failMicrophone("${name}")`);
    await ended(stateName);
  }

  await cdp.evalExpr("void (callProbe.noMediaDevices = true)");
  await click(cdp, CALL.start);
  await ended("no-media-devices");
}

export async function run(context) {
  const { cdp, log } = context;
  await log("no real OpenAI was called: a stand-in answers the connection from a second tab");
  await withCallApp(context, FAKE_KEY, async ({ standIn }) => {
    await checkEverySize(context, "before", [CALL.start]);

    await click(cdp, CALL.start);
    await waitForStatus(cdp, "Speaking");
    await checkEverySize(context, "during", [CALL.status, CALL.time, CALL.mute, CALL.hangup], () =>
      standIn.partner(`emit({ type: "session.input_transcript.delta", delta: "はい" })`),
    );

    await waitForStatus(cdp, "Listening");
    await skipTime(cdp, 125_000);
    await waitForPresent(cdp, CALL.line, "the call ended by itself");
    await checkEverySize(context, "after", [CALL.start, CALL.length, CALL.line]);
    await checkMicrophoneLines(context);
  });
}
