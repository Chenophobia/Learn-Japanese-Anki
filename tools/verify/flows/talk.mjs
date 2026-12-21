import { CdpSession, sleep, waitFor } from "../lib/cdp.mjs";
import { findFreePort, openIsolatedTab, startServer, stopServer } from "../lib/harness.mjs";
import {
  REVIEW_WITH_CORRECTIONS,
  REVIEW_WITH_NOTHING_TO_CORRECT,
  startStandInClaude,
} from "../lib/stand-in-claude.mjs";
import { startStandInVoicevox } from "../lib/stand-in-voicevox.mjs";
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
const END_REVIEW = '[data-testid="talk-end-review"]';
const REVIEW = '[data-testid="talk-review"]';
const REVIEW_CORRECTION = '[data-testid="talk-review-correction"]';
const REVIEW_NO_CORRECTIONS = '[data-testid="talk-review-no-corrections"]';
const REVIEW_ENCOURAGEMENT = '[data-testid="talk-review-encouragement"]';
const SOUND_TOGGLE = 'button[aria-label^="Automatic sound"]';
const PLAY_SOUND = 'button[aria-label="Play sound"]';
const SPEAKING = '[data-testid="talk-sentence"][data-speaking="true"]';

const EXPECTED_SENTENCES = ["いらっしゃいませ。", "こちらへどうぞ。", "何になさいますか。"];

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

function synthRequests(voicevox) {
  return voicevox.requests.filter((req) => req.path === "/synthesis");
}

function spokenTexts(voicevox) {
  return voicevox.requests.filter((req) => req.path === "/audio_query").map((req) => req.text);
}

async function voiceCreditShown(cdp) {
  return cdp.evalExpr(
    `[...document.querySelectorAll("p")].some((p) => p.textContent.includes("Voice: VOICEVOX"))`,
  );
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
  await click(cdp, `[data-testid="talk-starter"][data-topic="${topic}"]`);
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

async function assertSpeaksInOrderWhileStreaming(cdp, log, shot, voicevox, standIn) {
  await waitFor(() => (synthRequests(voicevox).length >= 1 ? true : null), {
    label: "a sentence is sent for speech while the reply is still arriving",
    timeoutMs: 8000,
  });
  const firstSynthAt = synthRequests(voicevox)[0].at;

  const speaking = await waitFor(
    () => cdp.evalExpr(`document.querySelector(${JSON.stringify(SPEAKING)})?.textContent ?? null`),
    { label: "the sentence being spoken is marked in the text", timeoutMs: 8000 },
  );
  await shot("04-speaking-sentence-marked");

  await waitForStreamingDone(cdp, "the opening line finished streaming");
  await waitFor(() => (synthRequests(voicevox).length >= EXPECTED_SENTENCES.length ? true : null), {
    label: "every sentence of the opening reply was sent for speech",
    timeoutMs: 8000,
  });
  const claudeFinishedAt = standIn.finishedAt();
  if (claudeFinishedAt === 0 || firstSynthAt >= claudeFinishedAt) {
    throw new Error(
      `first /synthesis (${firstSynthAt}) did not precede the end of the NDJSON stream (${claudeFinishedAt})`,
    );
  }
  const texts = spokenTexts(voicevox).slice(0, EXPECTED_SENTENCES.length);
  for (let i = 0; i < EXPECTED_SENTENCES.length; i++) {
    if (texts[i] !== EXPECTED_SENTENCES[i]) {
      throw new Error(
        `sentences were not spoken in order: expected ${JSON.stringify(EXPECTED_SENTENCES)}, got ${JSON.stringify(texts)}`,
      );
    }
  }
  await log(
    `step 1/2: the reply's sentences were requested in order ${JSON.stringify(texts)} while it was still arriving (first /synthesis at ${firstSynthAt}, stream ended at ${claudeFinishedAt})`,
  );
  await log(`step 3: the spoken sentence "${speaking}" was marked in the text`);
}

async function assertReplayButton(cdp, log, voicevox) {
  voicevox.requests.length = 0;
  await waitForCount(cdp, PLAY_SOUND, 1, "a speaker button sits beside the partner line");
  await click(cdp, PLAY_SOUND);
  await waitFor(() => (synthRequests(voicevox).length >= EXPECTED_SENTENCES.length ? true : null), {
    label: "the speaker button speaks the whole line again",
    timeoutMs: 8000,
  });
  const texts = spokenTexts(voicevox).slice(0, EXPECTED_SENTENCES.length);
  for (let i = 0; i < EXPECTED_SENTENCES.length; i++) {
    if (texts[i] !== EXPECTED_SENTENCES[i]) {
      throw new Error(`replay spoke the wrong order: ${JSON.stringify(texts)}`);
    }
  }
  await log("step 6: the speaker button beside a partner line speaks that line again, in order");
}

async function assertSoundOffMakesNoRequest(cdp, log, voicevox) {
  await click(cdp, SOUND_TOGGLE);
  const offLabel = await cdp.evalExpr(
    `document.querySelector(${JSON.stringify(SOUND_TOGGLE)})?.getAttribute("aria-label")`,
  );
  if (offLabel !== "Automatic sound: off") {
    throw new Error(`sound toggle did not switch off, got ${offLabel}`);
  }
  voicevox.requests.length = 0;
  await cdp.evalExpr(setReactValue(INPUT, "こんにちは"));
  await click(cdp, SEND);
  await waitForCount(cdp, USER_TURN, 1, "the typed line appears at once");
  await waitForStreamingDone(cdp, "the reply with sound off finished streaming");
  await sleep(600);
  const synths = synthRequests(voicevox).length;
  if (synths !== 0) {
    throw new Error(`sound off still asked for speech: ${synths} /synthesis requests`);
  }
  if (await present(cdp, PLAY_SOUND)) {
    throw new Error("a speaker button was offered with sound off");
  }
  await log("step 4: with sound off no speech request is made and no speaker button is shown");
}

async function assertStopEmptiesQueue(cdp, log, voicevox) {
  await click(cdp, SOUND_TOGGLE);
  const onLabel = await cdp.evalExpr(
    `document.querySelector(${JSON.stringify(SOUND_TOGGLE)})?.getAttribute("aria-label")`,
  );
  if (onLabel !== "Automatic sound: on") {
    throw new Error(`sound toggle did not switch back on, got ${onLabel}`);
  }
  voicevox.requests.length = 0;
  await cdp.evalExpr(setReactValue(INPUT, "元気です、ありがとう"));
  await click(cdp, SEND);
  await waitFor(() => cdp.evalExpr(`!!document.querySelector(${JSON.stringify(STOP)})`), {
    label: "Stop button shown while a reply streams",
  });
  await waitFor(() => (synthRequests(voicevox).length >= 1 ? true : null), {
    label: "the first sentence is on its way before stopping",
    timeoutMs: 8000,
  });
  await click(cdp, STOP);
  await waitForStreamingDone(cdp, "streaming stopped after clicking Stop");
  await sleep(150);
  const afterStop = synthRequests(voicevox).length;
  await sleep(1500);
  const settled = synthRequests(voicevox).length;
  if (settled !== afterStop) {
    throw new Error(
      `Stop did not empty the queue: /synthesis grew from ${afterStop} to ${settled} after Stop`,
    );
  }
  if (settled >= EXPECTED_SENTENCES.length) {
    throw new Error(
      `Stop was clicked too late to prove anything was dropped: ${settled} sentences already spoken`,
    );
  }
  await log(
    `step 5: Stop dropped the rest of the queue (${afterStop} sentence(s) dispatched, none after)`,
  );
}

async function assertTalkFlow(cdp, log, shot, repoRoot, dataDir, user) {
  const standIn = await startStandInClaude(REVIEW_WITH_CORRECTIONS);
  const voicevox = await startStandInVoicevox();
  const port = await findFreePort();
  const server = await startServer(repoRoot, dataDir, port, {
    ANTHROPIC_API_KEY: "fake-verify-key",
    ANTHROPIC_BASE_URL: standIn.url,
    VOICEVOX_URL: voicevox.url,
    VOICEVOX_SPEAKER: String(voicevox.speakerId),
  });
  try {
    const base = `http://127.0.0.1:${port}`;
    await signIn(cdp, base, user);
    await cdp.navigate(`${base}/talk`);

    await waitForCount(cdp, STARTER, 6, "six starters shown");
    await log("step 2: six starters offered");
    await shot("02-starters-desktop");
    await assertHeaderFitsNarrow(cdp, log, shot, "02-starters");

    voicevox.requests.length = 0;
    await click(cdp, '[data-testid="talk-starter"][data-topic="restaurant"]');
    await waitForCount(cdp, PARTNER_TURN, 1, "partner speaks first");
    if (!(await present(cdp, SOUND_TOGGLE))) {
      throw new Error("the sound on/off toggle is missing while speech is configured");
    }
    await assertSpeaksInOrderWhileStreaming(cdp, log, shot, voicevox, standIn);
    if (!(await voiceCreditShown(cdp))) {
      throw new Error("the VOICEVOX voice credit was not shown");
    }
    await log("step 8: /talk shows the credit 'Voice: VOICEVOX — <name>' while a voice is in use");
    await shot("03-in-progress-desktop");
    await assertHeaderFitsNarrow(cdp, log, shot, "03-in-progress");

    await assertReplayButton(cdp, log, voicevox);
    await assertSoundOffMakesNoRequest(cdp, log, voicevox);
    await assertStopEmptiesQueue(cdp, log, voicevox);

    await click(cdp, END_REVIEW);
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

    await click(cdp, NEW_TALK);
    await waitForCount(cdp, STARTER, 6, "New talk returns to the starters");
    await log("step 5: New talk clears the conversation and returns to the starters");
  } finally {
    await stopServer(server);
    await voicevox.close();
    await standIn.close();
  }
}

async function assertSpeechDisabled(cdp, log, shot, repoRoot, dataDir, user) {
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
    await waitForCount(cdp, STARTER, 6, "starters still offered with speech off");
    await click(cdp, '[data-testid="talk-starter"][data-topic="restaurant"]');
    await waitForCount(cdp, PARTNER_TURN, 1, "partner still speaks with speech off");
    await waitForStreamingDone(cdp, "the opening line finished streaming with speech off");

    if (await present(cdp, SOUND_TOGGLE)) {
      throw new Error("a sound toggle was shown even though VOICEVOX_URL is unset");
    }
    if (await present(cdp, PLAY_SOUND)) {
      throw new Error("a speaker button was shown even though VOICEVOX_URL is unset");
    }
    if (await present(cdp, SPEAKING)) {
      throw new Error("a sentence was marked as speaking even though VOICEVOX_URL is unset");
    }
    if (await voiceCreditShown(cdp)) {
      throw new Error("a voice credit was shown even though VOICEVOX_URL is unset");
    }
    await log(
      "step 9: with VOICEVOX_URL unset, /talk shows no sound controls and the typed talk works as in LJA-19",
    );
    await shot("05-speech-disabled");
  } finally {
    await stopServer(server);
    await standIn.close();
  }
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
    if (await present(cdp, SOUND_TOGGLE)) {
      throw new Error("a sound toggle was shown on the not-set-up screen");
    }
    if (await voiceCreditShown(cdp)) {
      throw new Error("a voice credit was shown on the not-set-up screen");
    }
    await log(
      'step 9: with no ANTHROPIC_API_KEY, /talk shows the "not set up" message and no sound controls',
    );
    await shot("01-not-set-up-desktop");
    await assertHeaderFitsNarrow(cdp, log, shot, "01-not-set-up");
  } finally {
    await stopServer(server);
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
    await click(cdp, '[data-testid="talk-starter"][data-topic="free"]');
    await waitForCount(cdp, PARTNER_TURN, 1, "partner speaks first");
    await waitForStreamingDone(cdp, "the opening line finished streaming");

    await cdp.evalExpr(setReactValue(INPUT, "こんにちは"));
    await click(cdp, SEND);
    await waitForCount(cdp, USER_TURN, 1, "the first user line appears");
    await waitForStreamingDone(cdp, "the first reply finished streaming");

    await cdp.evalExpr(setReactValue(INPUT, "げんきです"));
    await click(cdp, SEND);
    await waitForCount(cdp, USER_TURN, 2, "the second user line appears");
    await waitForStreamingDone(cdp, "the second reply finished streaming");

    await click(cdp, END_REVIEW);
    await waitForCount(cdp, REVIEW_NO_CORRECTIONS, 1, "the nothing-to-correct message appears");
    await log("end-and-review step 3: a talk with no mistakes says so plainly");
    await shot("06-review-nothing-to-correct-desktop");
    await assertHeaderFitsNarrow(cdp, log, shot, "06-review-nothing-to-correct");
  } finally {
    await stopServer(server);
    await standIn.close();
  }
}

async function assertVoiceFlow(cdp, log, shot, repoRoot, dataDir, user, browser, browserContextId) {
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
    await browser.send("Browser.setPermission", {
      permission: { name: "microphone" },
      setting: "granted",
      origin: base,
      browserContextId,
    });
    await startTalk(cdp, base, user, "restaurant");

    await waitFor(() => (synthRequests(voicevox).length >= 1 ? true : null), {
      label: "the opening line is sent for speech",
      timeoutMs: 8000,
    });
    const beforeMicPress = synthRequests(voicevox).length;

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
    await waitFor(async () => ((await present(cdp, SPEAKING)) ? null : true), {
      label: "pressing the mic stops the partner's speech",
    });
    await sleep(300);
    const afterMicPress = synthRequests(voicevox).length;
    if (afterMicPress !== beforeMicPress) {
      throw new Error(
        `pressing the mic should stop speech, not request more of it: ${beforeMicPress} -> ${afterMicPress}`,
      );
    }
    await log("step 6: pressing the mic stops the partner's speech that was playing (LJA-20)");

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
    await voicevox.close();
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
  await assertTalkFlow(cdp, log, shot, repoRoot, dataDir, user);
  await runIsolated(cdpPort, (freshCdp, browser, browserContextId) =>
    assertVoiceFlow(freshCdp, log, shot, repoRoot, dataDir, user, browser, browserContextId),
  );
  await runIsolated(cdpPort, (freshCdp) =>
    assertSpeechDisabled(freshCdp, log, shot, repoRoot, dataDir, user),
  );
  await runIsolated(cdpPort, (freshCdp) =>
    assertNotSetUp(freshCdp, log, shot, repoRoot, dataDir, user),
  );
  await runIsolated(cdpPort, (freshCdp) =>
    assertNothingToCorrect(freshCdp, log, shot, repoRoot, dataDir, user),
  );
  await runIsolated(cdpPort, (freshCdp, browser, browserContextId) =>
    assertMicRefused(freshCdp, log, shot, repoRoot, dataDir, user, browser, browserContextId),
  );
}
