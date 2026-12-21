import { CdpSession, waitFor } from "../lib/cdp.mjs";
import { findFreePort, openIsolatedTab, startServer, stopServer } from "../lib/harness.mjs";
import {
  REVIEW_WITH_CORRECTIONS,
  REVIEW_WITH_NOTHING_TO_CORRECT,
  startStandInClaude,
} from "../lib/stand-in-claude.mjs";

const STARTER = '[data-testid="talk-starter"]';
const PARTNER_TURN = '[data-testid="talk-turn"][data-role="partner"]';
const USER_TURN = '[data-testid="talk-turn"][data-role="user"]';
const SEND = '[data-testid="talk-send"]';
const STOP = '[data-testid="talk-stop"]';
const NEW_TALK = '[data-testid="talk-new"]';
const INPUT = '[data-testid="talk-input"]';
const NOT_SET_UP = '[data-testid="talk-not-set-up"]';
const END_REVIEW = '[data-testid="talk-end-review"]';
const REVIEW = '[data-testid="talk-review"]';
const REVIEW_CORRECTION = '[data-testid="talk-review-correction"]';
const REVIEW_NO_CORRECTIONS = '[data-testid="talk-review-no-corrections"]';
const REVIEW_ENCOURAGEMENT = '[data-testid="talk-review-encouragement"]';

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
  const standIn = await startStandInClaude(REVIEW_WITH_CORRECTIONS);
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

    await cdp.evalExpr(click(END_REVIEW));
    await waitForCount(cdp, REVIEW, 1, "the review appears");
    await waitForCount(cdp, REVIEW_CORRECTION, 1, "the stand-in's correction appears");
    const encouragement = await cdp.evalExpr(
      `document.querySelector(${JSON.stringify(REVIEW_ENCOURAGEMENT)})?.textContent ?? ""`,
    );
    if (encouragement.length === 0) {
      throw new Error("expected an encouraging sentence in the review");
    }
    await log("end-and-review step 2: ending a two-line talk shows the stand-in's corrections");
    await shot("05-review-desktop");
    await assertHeaderFitsNarrow(cdp, log, shot, "05-review");

    await cdp.evalExpr(click(NEW_TALK));
    await waitForCount(cdp, STARTER, 6, "New talk returns to the starters");
    await log("step 7: New talk clears the conversation and returns to the starters");
  } finally {
    await stopServer(server);
    await standIn.close();
  }
}

async function assertNothingToCorrect(cdp, log, shot, repoRoot, dataDir, user) {
  const standIn = await startStandInClaude(REVIEW_WITH_NOTHING_TO_CORRECT);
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
    await cdp.evalExpr(click('[data-testid="talk-starter"][data-topic="free"]'));
    await waitForCount(cdp, PARTNER_TURN, 1, "partner speaks first");
    await waitForStreamingDone(cdp, "the opening line finished streaming");

    await cdp.evalExpr(setReactValue(INPUT, "こんにちは"));
    await cdp.evalExpr(click(SEND));
    await waitForCount(cdp, USER_TURN, 1, "the first user line appears");
    await waitForStreamingDone(cdp, "the first reply finished streaming");

    await cdp.evalExpr(setReactValue(INPUT, "げんきです"));
    await cdp.evalExpr(click(SEND));
    await waitForCount(cdp, USER_TURN, 2, "the second user line appears");
    await waitForStreamingDone(cdp, "the second reply finished streaming");

    await cdp.evalExpr(click(END_REVIEW));
    await waitForCount(cdp, REVIEW_NO_CORRECTIONS, 1, "the nothing-to-correct message appears");
    await log("end-and-review step 3: a talk with no mistakes says so plainly");
    await shot("06-review-nothing-to-correct-desktop");
    await assertHeaderFitsNarrow(cdp, log, shot, "06-review-nothing-to-correct");
  } finally {
    await stopServer(server);
    await standIn.close();
  }
}

async function onFreshTab(cdpPort, run) {
  const tab = await openIsolatedTab(cdpPort, CdpSession);
  const freshCdp = new CdpSession(tab.webSocketDebuggerUrl);
  await freshCdp.connect();
  await freshCdp.send("Page.enable");
  await freshCdp.send("Runtime.enable");
  try {
    await run(freshCdp);
  } finally {
    freshCdp.close();
    await tab.close();
  }
}

export async function run({ cdp, log, shot, cdpPort, repoRoot, dataDir, user }) {
  await assertTalkFlow(cdp, log, shot, repoRoot, dataDir, user);
  await onFreshTab(cdpPort, (freshCdp) =>
    assertNotSetUp(freshCdp, log, shot, repoRoot, dataDir, user),
  );
  await onFreshTab(cdpPort, (freshCdp) =>
    assertNothingToCorrect(freshCdp, log, shot, repoRoot, dataDir, user),
  );
}
