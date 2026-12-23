import {
  ASKING,
  assertTrue,
  CALL,
  click,
  ensureTheme,
  FAKE_KEY,
  openTalk,
  present,
  skipTime,
  THEMES,
  textOf,
  waitForPresent,
  waitForStatus,
  withCallApp,
} from "../lib/call.mjs";
import { sleep, waitFor } from "../lib/cdp.mjs";
import { clearDevice, setDevice } from "../lib/devices.mjs";

const SHOT_SIZES = [
  { width: 390, height: 844 },
  { width: 1180, height: 820 },
];
const LOUD = 0.01;
const QUIET = 0.001;
const SIGN_OUT = 'header button[aria-label="Sign out"]';
const LEARNER_SPOKE = `emit({ type: "session.input_transcript.delta", delta: "はい" })`;

async function shootEverySize({ cdp, shot }, label) {
  for (const theme of THEMES) {
    await ensureTheme(cdp, theme);
    for (const size of SHOT_SIZES) {
      await setDevice(cdp, size);
      await sleep(250);
      await shot(`${label}-${size.width}x${size.height}-${theme}`);
    }
  }
  await clearDevice(cdp);
}

function openTracks(cdp) {
  return cdp.evalExpr("callProbe.openTracks()");
}

async function partnerGotClose(standIn) {
  const events = await standIn.partner("events()");
  return events.some((event) => event.type === "session.close");
}

async function waitForLevel(read, isWanted, label) {
  return waitFor(
    async () => {
      const level = await read();
      return isWanted(level) ? { level } : null;
    },
    { label, timeoutMs: 8000 },
  );
}

async function startCall(cdp) {
  await click(cdp, CALL.start);
  await waitForStatus(cdp, "Speaking");
}

async function assertEnded(cdp, line, label) {
  await waitForPresent(cdp, CALL.start, `${label}: the Call button is back`, 30000);
  await waitFor(async () => line.test(await textOf(cdp, CALL.line)), {
    label: `${label}: its own line is shown`,
  });
  assertTrue((await openTracks(cdp)) === 0, `${label}: the microphone is still on`, null);
  assertTrue(!(await present(cdp, CALL.hangup)), `${label}: Hang up is still shown`, null);
}

async function assertKeyHidden(cdp, log) {
  const leaks = await cdp.evalExpr(`
    (async () => {
      const files = [...document.querySelectorAll("script[src], link[href]")].map((el) => el.src || el.href);
      const page = await (await fetch(location.href)).text();
      const loaded = await Promise.all(files.map(async (url) => (await fetch(url)).text()));
      const replies = await Promise.all(callProbe.replies);
      const texts = [document.documentElement.outerHTML, page, ...loaded, ...replies];
      return {
        scripts: document.querySelectorAll("script[src]").length,
        replies: replies.length,
        leaks: texts.filter((text) => text.includes(${JSON.stringify(FAKE_KEY)})).length,
      };
    })()
  `);
  assertTrue(leaks.scripts > 0 && leaks.replies > 0, "nothing was searched for the key", leaks);
  assertTrue(leaks.leaks === 0, "the key reached the browser", leaks);
  await log(`done-check 8: no page, script or reply holds the key ${JSON.stringify(leaks)}`);
}

async function checkReadyPage({ cdp, log }) {
  const page = await cdp.evalExpr(`({
    buttons: [...document.querySelectorAll("main button")].map((el) => el.textContent),
    fields: document.querySelectorAll("main input, main textarea, main select, main a").length,
  })`);
  assertTrue(
    page.buttons.join() === "Call" && page.fields === 0,
    "the page offers more than one Call button",
    page,
  );
  await log("done-check 1: /talk shows one Call button and nothing to choose or type");
}

async function checkConnecting({ cdp, log, shot }, standIn) {
  standIn.next.delayMs = 1500;
  const pressedAt = Date.now();
  await click(cdp, CALL.start);
  await waitForStatus(cdp, "Connecting…", 1000);
  const controls = (await present(cdp, CALL.mute)) && (await present(cdp, CALL.hangup));
  assertTrue(controls, "Mute and Hang up are not shown while connecting", null);
  await shot("connecting");
  await waitForStatus(cdp, "Speaking");
  standIn.next.delayMs = 0;

  const asked = await cdp.evalExpr(
    "callProbe.microphones.map(({ constraints, pressed }) => ({ constraints, pressed }))",
  );
  assertTrue(asked.length === 1 && asked[0].pressed, "the microphone was not asked once", asked);
  assertTrue(asked[0].constraints.audio.echoCancellation === true, "no echo cancellation", asked);

  assertTrue(standIn.requests.length === 1, "not exactly one session", standIn.requests.length);
  const { method, path, authorization, body } = standIn.requests[0];
  assertTrue(
    method === "POST" &&
      path === "/v1/live/sessions" &&
      authorization === `Bearer ${FAKE_KEY}` &&
      body.session.model === "gpt-live-1.2" &&
      body.session.audio.output.voice === "harema",
    "the wrong session was asked for",
    { method, path, body },
  );
  await log(
    "done-check 2: one press asks for the microphone, connects, and the partner speaks first",
  );

  const sentAfter = standIn.requests[0].at - pressedAt;
  assertTrue(sentAfter < 2000, "an offer with all its addresses waited", sentAfter);
  await log(`LJA-32 1: gathering complete, the offer left ${sentAfter} ms after the press`);
}

async function pressCall(cdp, standIn, probeFlags) {
  const sessions = standIn.requests.length;
  await cdp.evalExpr(`void Object.assign(callProbe, ${JSON.stringify(probeFlags)})`);
  const pressedAt = Date.now();
  await click(cdp, CALL.start);
  await waitForStatus(cdp, "Connecting…", 1000);
  return { pressedAt, offers: () => standIn.requests.slice(sessions) };
}

async function hangUpAndReleaseGathering(cdp, label) {
  await click(cdp, CALL.hangup);
  await assertEnded(cdp, /^$/, label);
  await cdp.evalExpr("void (callProbe.stallGathering = false)");
}

async function checkSlowGathering({ cdp, log, shot }, standIn) {
  const { pressedAt, offers } = await pressCall(cdp, standIn, { stallGathering: true });
  await waitForStatus(cdp, "Speaking", 8000);
  assertTrue(offers().length === 1, "not exactly one offer", offers().length);
  const waited = offers()[0].at - pressedAt;
  assertTrue(waited >= 2000 && waited < 4000, "the offer did not leave after 2 seconds", waited);
  await shot("slow-gathering");
  await hangUpAndReleaseGathering(cdp, "hung up after a slow start");
  await log(
    `LJA-32 2: gathering held open, the offer left after ${waited} ms and the call reached "Speaking"`,
  );
}

async function checkLateAddress({ cdp, log }, standIn) {
  const flags = { stallGathering: true, hideAddresses: true };
  const { offers } = await pressCall(cdp, standIn, flags);
  await sleep(3000);
  assertTrue(offers().length === 0, "an offer left without an address", null);
  assertTrue(await present(cdp, CALL.hangup), "the call did not wait for an address", null);
  const shownAt = Date.now();
  await cdp.evalExpr("callProbe.showAddresses()");
  await waitForStatus(cdp, "Speaking", 8000);
  assertTrue(offers().length === 1, "not exactly one offer", offers().length);
  const took = offers()[0].at - shownAt;
  assertTrue(took < 1000, "the offer did not leave with the first address", took);
  await hangUpAndReleaseGathering(cdp, "hung up after a late address");
  await log(
    `LJA-32 3: no address after 3 s, nothing sent; the offer left ${took} ms after the first one`,
  );
}

async function checkNoAddress({ cdp, log }, standIn) {
  const { offers } = await pressCall(cdp, standIn, { hideAddresses: true });
  await sleep(2500);
  await skipTime(cdp, 5500);
  await sleep(600);
  assertTrue(await present(cdp, CALL.hangup), "given up before ten seconds", null);
  await skipTime(cdp, 2000);
  await assertEnded(cdp, /could not connect/, "ten seconds without an address");
  await cdp.evalExpr("callProbe.showAddresses()");
  await sleep(500);
  assertTrue(offers().length === 0, "an offer left for a call with no address", null);
  await log(
    "LJA-32 3: ten seconds without any address ends the call as unable to connect, microphone off",
  );
}

async function checkHangUpWhileGathering({ cdp, log }, standIn) {
  const { offers } = await pressCall(cdp, standIn, { stallGathering: true });
  await sleep(500);
  const hungUpAt = Date.now();
  await hangUpAndReleaseGathering(cdp, "hung up during the wait");
  const took = Date.now() - hungUpAt;
  assertTrue(took < 1000, "hanging up did not end the call at once", took);
  await sleep(2500);
  assertTrue(offers().length === 0, "an offer left after hanging up", offers().length);
  await log(`LJA-32 5: hung up during the wait in ${took} ms, no offer left afterwards`);
}

async function holdMicrophone(cdp) {
  await cdp.evalExpr("void Object.assign(callProbe, { holdMicrophone: true, statuses: [] })");
  const pressedAt = Date.now();
  await click(cdp, CALL.start);
  await waitForStatus(cdp, ASKING, 1000);
  return Date.now() - pressedAt;
}

async function answerHeldMicrophone(cdp) {
  await cdp.evalExpr("callProbe.answerMicrophone()");
  await waitFor(() => cdp.evalExpr("callProbe.microphones.at(-1).stream !== null"), {
    label: "the late microphone was granted",
  });
  await sleep(200);
  assertTrue((await openTracks(cdp)) === 0, "a late microphone was left on", null);
}

async function checkMicrophoneQuestion({ cdp, log, shot }, standIn) {
  const sessions = standIn.requests.length;

  const appeared = await holdMicrophone(cdp);
  assertTrue(await present(cdp, CALL.hangup), "no Hang up during the question", null);
  await shot("asking");
  await cdp.evalExpr("callProbe.answerMicrophone()");
  await waitForStatus(cdp, "Speaking");
  const seen = await cdp.evalExpr("callProbe.statuses");
  assertTrue(
    seen.slice(0, 4).join("|") === ["Connecting…", ASKING, "Connecting…", "Speaking"].join("|"),
    "the status did not go from the question to connecting",
    seen,
  );
  await click(cdp, CALL.hangup);
  await assertEnded(cdp, /^$/, "hung up after answering the question");
  await log(`LJA-34 1 and 2: the question line showed after ${appeared} ms, then "Connecting…"`);

  await cdp.evalExpr("void Object.assign(callProbe, { holdMicrophone: false, statuses: [] })");
  await startCall(cdp);
  const quick = await cdp.evalExpr("callProbe.statuses");
  assertTrue(!quick.includes(ASKING), "the question line flashed with permission given", quick);
  await click(cdp, CALL.hangup);
  await assertEnded(cdp, /^$/, "hung up after a call with permission");
  await log(`LJA-34 2: with permission given the statuses were ${JSON.stringify(quick)}`);

  const answered = standIn.requests.length;
  await holdMicrophone(cdp);
  await click(cdp, CALL.hangup);
  await assertEnded(cdp, /^$/, "hung up during the question");
  await answerHeldMicrophone(cdp);
  await log("LJA-34 6: Hang up works during the question, and a later grant is switched off");

  await holdMicrophone(cdp);
  await skipTime(cdp, 55_000);
  await sleep(600);
  assertTrue(await present(cdp, CALL.hangup), "the question was given up before 60 s", null);
  await skipTime(cdp, 5000);
  await assertEnded(cdp, /microphone was not allowed.*choose Allow/, "60 s without an answer");
  await shot("unanswered");
  await answerHeldMicrophone(cdp);
  assertTrue(standIn.requests.length === answered, "a session without a microphone", null);
  await log(`LJA-34 3: after 60 s the page says "${await textOf(cdp, CALL.line)}"`);

  for (const [name, line] of [
    ["NotFoundError", /No microphone was found/],
    ["NotReadableError", /Another program is using the microphone/],
    ["AbortError", /microphone did not start/],
  ]) {
    await holdMicrophone(cdp);
    await cdp.evalExpr(`callProbe.failMicrophone("${name}")`);
    await assertEnded(cdp, line, name);
    await log(`LJA-34 4: ${name} says "${await textOf(cdp, CALL.line)}"`);
  }
  await cdp.evalExpr("void (callProbe.holdMicrophone = false)");
  assertTrue(standIn.requests.length === sessions + 2, "a failed microphone made a session", null);
}

async function checkRefusedMicrophone({ cdp, log, shot }, standIn, setMicrophone) {
  const sessions = standIn.requests.length;
  await setMicrophone("denied");
  await click(cdp, CALL.start);
  await assertEnded(cdp, /microphone is blocked/, "a refused microphone");
  assertTrue(standIn.requests.length === sessions, "a session without a microphone", null);
  await shot("microphone-refused");
  await setMicrophone("granted");
  await log(`LJA-34 4: refused says "${await textOf(cdp, CALL.line)}"`);
}

async function checkNoMediaDevices({ cdp, log, shot }) {
  await cdp.evalExpr("void (callProbe.noMediaDevices = true)");
  await click(cdp, CALL.start);
  await assertEnded(cdp, /Chrome, Edge or Safari/, "no media devices");
  await shot("no-media-devices");
  await cdp.evalExpr("void (callProbe.noMediaDevices = false)");
  await log(`LJA-34 5: without media devices the page says "${await textOf(cdp, CALL.line)}"`);
}

async function checkStandInRefusal({ log }, standIn) {
  const res = await fetch(`${standIn.url}/live/sessions`, {
    method: "POST",
    body: JSON.stringify({ session: { input: [] }, transport: { sdp: "v=0\r\n" } }),
  });
  assertTrue(res.status === 400, "the stand-in took an offer with no address", res.status);
  await log(
    `LJA-32 4: the stand-in refuses an offer with no a=candidate line, status ${res.status}`,
  );
}

async function checkServiceEvents({ cdp, log, shot }, standIn) {
  await startCall(cdp);
  await standIn.partner(`sendText("not json {")`);
  await sleep(500);
  const errors = await cdp.evalExpr("callProbe.errors");
  assertTrue(errors.length === 0, "a message that is not JSON raised an error", errors);
  assertTrue(await present(cdp, CALL.hangup), "a message that is not JSON ended the call", null);
  await log("LJA-31 5: a message that is not JSON is ignored, with no error, and the call goes on");

  await standIn.partner(`emit({ type: "session.closed", reason: "content" })`);
  await assertEnded(cdp, /service stopped the call/, "closed for its content");
  await shot("stopped-by-service");
  await log(`LJA-31 4: a call closed for content says "${await textOf(cdp, CALL.line)}"`);
}

async function checkSoundBothWays({ cdp, log }, standIn) {
  await cdp.evalExpr(
    `void (window.partnerLevel = meterFor(new AudioContext(), document.querySelector(${JSON.stringify(CALL.audio)}).srcObject))`,
    { userGesture: true },
  );
  const partner = await waitForLevel(
    () => cdp.evalExpr("partnerLevel()"),
    (level) => level > LOUD,
    "the partner's sound reaches the page",
  );
  const paused = await cdp.evalExpr(`document.querySelector(${JSON.stringify(CALL.audio)}).paused`);
  assertTrue(!paused, "the partner's sound is not playing", paused);

  const microphone = await cdp.evalExpr(`
    callProbe.microphones[0].stream.getAudioTracks().map(({ readyState, enabled }) => ({ readyState, enabled }))
  `);
  const open = microphone.length === 1 && microphone[0].readyState === "live";
  assertTrue(open && microphone[0].enabled, "the microphone closed while the partner speaks", {
    microphone,
  });
  const talkedOver = await standIn.partner("level()");
  await log(
    `done-check 3: the partner is heard (level ${partner.level.toFixed(3)}) with the microphone open (level at the partner ${talkedOver.toFixed(3)})`,
  );

  await waitForStatus(cdp, "Listening");
  const learner = await waitForLevel(
    () => standIn.partner("level()"),
    (level) => level > LOUD,
    "the learner's sound reaches the partner",
  );
  await log(`done-check 3: the learner is heard with no press (level ${learner.level.toFixed(3)})`);

  await standIn.partner(LEARNER_SPOKE);
  await standIn.partner("speak(1000)");
  await waitForStatus(cdp, "Speaking");
  await waitForStatus(cdp, "Listening");
  await log("done-check 2: the partner answers a second turn with no press");
}

async function checkMute({ cdp, log }, standIn) {
  const isQuiet = (level) => level < QUIET;
  await click(cdp, CALL.mute);
  await waitForStatus(cdp, "Muted");
  await waitForLevel(() => standIn.partner("level()"), isQuiet, "mute silences the learner");
  await sleep(1500);
  const still = await standIn.partner("level()");
  assertTrue(isQuiet(still), "sound got through while muted", still);
  assertTrue((await textOf(cdp, CALL.mute)) === "Unmute", "the button does not say Unmute", null);

  await click(cdp, CALL.mute);
  await waitForStatus(cdp, "Listening");
  await waitForLevel(
    () => standIn.partner("level()"),
    (level) => level > LOUD,
    "unmute sends the learner's sound again",
  );
  await log("done-check 3: Mute stops the learner's sound and Unmute sends it again");
}

async function checkEventsDuringCall({ cdp, log }, standIn) {
  await standIn.partner(
    `emit({ type: "session.delegation.created", delegation: { id: "del_1", type: "delegation", target: "client" } })`,
  );
  const reply = await waitFor(
    async () => {
      const events = await standIn.partner("events()");
      return events.find((event) => event.type === "session.instructions.append") ?? null;
    },
    { label: "the app answers a handed-over task" },
  );
  assertTrue(
    reply.delegation_id === "del_1" && reply.content.length > 0,
    "the handed-over task was not given back",
    reply,
  );
  await log("the partner's hand-over is answered with: do it yourself");

  await standIn.partner(`emit({ type: "session.usage.updated" })`);
  await standIn.partner(`emit({ type: "error", error: { code: "unknown_parameter" } })`);
  await sleep(500);
  assertTrue(await present(cdp, CALL.hangup), "a harmless event ended the call", null);
}

async function checkAwakeAndQuiet({ cdp, log }) {
  const { asked, held, otherSounds } = await cdp.evalExpr(`({
    asked: callProbe.locks.map((entry) => entry.type),
    held: callProbe.locks.some((entry) => entry.lock && !entry.lock.released),
    otherSounds: [...document.querySelectorAll("audio")].filter(
      (el) => !el.matches(${JSON.stringify(CALL.audio)}) && !el.paused,
    ).length,
  })`);
  assertTrue(asked.includes("screen"), "the screen was not asked to stay awake", asked);
  assertTrue(otherSounds === 0, "a card sound plays during the call", otherSounds);
  await log(`done-check 9: the screen is asked to stay awake (held: ${held}), no card sound plays`);
}

async function checkHangUp({ cdp, log }, standIn) {
  const time = await textOf(cdp, CALL.time);
  assertTrue(/^\d+:\d\d$/.test(time) && time !== "0:00", "no minutes and seconds", time);
  const pressedAt = Date.now();
  await click(cdp, CALL.hangup);
  await waitFor(async () => (await openTracks(cdp)) === 0 && (await partnerGotClose(standIn)), {
    label: "hanging up closes the session and the microphone",
    timeoutMs: 2000,
    intervalMs: 25,
  });
  await waitForPresent(cdp, CALL.start, "the Call button is back");
  const took = Date.now() - pressedAt;
  assertTrue(took <= 2000, "hanging up took more than two seconds", took);
  const length = await textOf(cdp, CALL.length);
  assertTrue(/^Call ended\. It lasted \d+:\d\d\.$/.test(length), "no call length", length);
  assertTrue(!(await present(cdp, CALL.line)), "hanging up needs no reason", null);
  const stillAwake = await cdp.evalExpr(
    "callProbe.locks.some((entry) => entry.lock && !entry.lock.released)",
  );
  assertTrue(!stillAwake, "the screen is still kept awake after the call", stillAwake);
  await log(`done-check 5: hung up in ${took} ms, session closed, microphone off, "${length}"`);
}

async function checkWhileConnecting({ cdp, log }, standIn) {
  standIn.next.delayMs = 1500;
  await click(cdp, CALL.start);
  await waitForStatus(cdp, "Connecting…", 1000);
  await click(cdp, CALL.hangup);
  await assertEnded(cdp, /^$/, "hung up while connecting");
  assertTrue(!(await present(cdp, CALL.length)), "a call that never started has a length", null);
  await sleep(2500);
  await assertEnded(cdp, /^$/, "the late answer to a call already hung up");

  await click(cdp, CALL.start);
  await waitForStatus(cdp, "Connecting…", 1000);
  await click(cdp, CALL.mute);
  await waitForStatus(cdp, "Speaking");
  await waitForStatus(cdp, "Muted");
  await waitForLevel(
    () => standIn.partner("level()"),
    (level) => level < QUIET,
    "Mute pressed while connecting holds once connected",
  );
  standIn.next.delayMs = 0;
  await click(cdp, CALL.hangup);
  await assertEnded(cdp, /^$/, "hung up while muted");
  await log("Hang up and Mute both work while the call is still connecting");
}

async function checkLimits({ cdp, log }, standIn) {
  await startCall(cdp);
  for (let step = 0; step < 16; step++) {
    await skipTime(cdp, 110_000);
    await standIn.partner(LEARNER_SPOKE);
    await sleep(150);
  }
  await waitFor(async () => /^29:\d\d$/.test(await textOf(cdp, CALL.time)), {
    label: "the call is still on after 29 minutes of talking",
  });
  await skipTime(cdp, 60_000);
  await assertEnded(cdp, /30 minutes/, "the time limit");
  const length = await textOf(cdp, CALL.length);
  assertTrue(/It lasted 30:\d\d\./.test(length), "the wrong length after 30 minutes", length);
  await log("done-check 6: a call ends by itself after 30 minutes and says why");

  await startCall(cdp);
  await waitForStatus(cdp, "Listening");
  await skipTime(cdp, 100_000);
  await sleep(600);
  assertTrue(await present(cdp, CALL.hangup), "silence ended the call too early", null);
  await skipTime(cdp, 25_000);
  await assertEnded(cdp, /2 minutes/, "the silence limit");
  await log("done-check 6: a call ends by itself after 2 minutes of silence and says why");
}

async function checkLostConnection({ cdp, log, shot }, standIn) {
  for (const how of ["closeChannel()", "vanish()"]) {
    await startCall(cdp);
    const requestsBefore = standIn.requests.length;
    await standIn.partner(how);
    await assertEnded(cdp, /connection was lost/, `lost by ${how}`);
    await sleep(2000);
    assertTrue(standIn.requests.length === requestsBefore, "the app called again by itself", how);
  }
  await shot("lost");
  await log("done-check 6: a lost connection says so, offers Call, and never calls by itself");
}

async function checkServiceFailures({ cdp, log, shot }, standIn) {
  for (const [failure, line] of [
    ["no-credit", /no credit/],
    ["down", /could not connect/],
  ]) {
    standIn.next.failure = failure;
    const sessions = standIn.requests.length;
    await click(cdp, CALL.start);
    await assertEnded(cdp, line, failure);
    assertTrue(standIn.requests.length === sessions + 1, `${failure}: not asked once`, null);
    await shot(failure);
  }
  standIn.next.failure = null;
  await log("done-check 7: no credit and a service that is down say so");
}

async function checkSignedOutEndpoint({ log }, base) {
  const res = await fetch(`${base}/api/talk/call`, { method: "POST", headers: { origin: base } });
  const caching = res.headers.get("cache-control");
  assertTrue(res.status === 401 && caching === "no-store", "signed out", [res.status, caching]);
  await log("done-check 8: signed out, the call endpoint answers 401 with no-store");
}

async function openTracksAtPagehide(cdp) {
  return cdp.evalExpr(`sessionStorage.getItem("openTracksAtPagehide")`);
}

async function checkLeaving({ cdp, log }, standIn, base) {
  await startCall(cdp);
  await click(cdp, 'header nav a[href="/study"]');
  await waitFor(async () => (await openTracks(cdp)) === 0 && (await partnerGotClose(standIn)), {
    label: "leaving the page closes the session and the microphone",
    timeoutMs: 2000,
  });
  await log("done-check 5: leaving the page ends the call");

  await openTalk(cdp, base);
  await cdp.evalExpr("sessionStorage.clear()");
  await startCall(cdp);
  const sessions = standIn.requests.length;
  const loaded = cdp.waitForEvent("Page.loadEventFired");
  await cdp.send("Page.reload");
  await loaded;
  await waitForPresent(cdp, CALL.start, "the Call button after a reload");
  assertTrue((await openTracksAtPagehide(cdp)) === "0", "a reload left the microphone on", null);
  await waitFor(
    async () => (await partnerGotClose(standIn)) || !(await standIn.partner("connected()")),
    { label: "a reload ends the session", timeoutMs: 20000 },
  );
  assertTrue(standIn.requests.length === sessions, "a reload called again by itself", null);
  await log("done-check 5: reloading the page ends the call");

  await cdp.evalExpr("sessionStorage.clear()");
  await startCall(cdp);
  await click(cdp, SIGN_OUT);
  await waitForPresent(cdp, 'input[name="username"]', "signed out, back at the login form");
  assertTrue(await partnerGotClose(standIn), "signing out did not close the session", null);
  await waitFor(async () => (await openTracksAtPagehide(cdp)) === "0", {
    label: "signing out turned the microphone off",
  });
  await log("done-check 5: signing out ends the call");
}

export async function run(context) {
  const { cdp, log, shot } = context;
  await log("no real OpenAI was called: a stand-in answers the connection from a second tab");

  await withCallApp(context, FAKE_KEY, async ({ base, standIn, setMicrophone }) => {
    await checkReadyPage(context);
    await shootEverySize(context, "before");
    await checkConnecting(context, standIn);
    await checkSoundBothWays(context, standIn);
    await checkMute(context, standIn);
    await checkEventsDuringCall(context, standIn);
    await checkAwakeAndQuiet(context);
    await shootEverySize(context, "during");
    await checkHangUp(context, standIn);
    await shootEverySize(context, "after");
    await checkWhileConnecting(context, standIn);
    await checkSlowGathering(context, standIn);
    await checkLateAddress(context, standIn);
    await checkNoAddress(context, standIn);
    await checkHangUpWhileGathering(context, standIn);
    await checkStandInRefusal(context, standIn);
    await checkMicrophoneQuestion(context, standIn);
    await checkRefusedMicrophone(context, standIn, setMicrophone);
    await checkNoMediaDevices(context);
    await checkServiceEvents(context, standIn);
    await checkLimits(context, standIn);
    await checkLostConnection(context, standIn);
    await checkServiceFailures(context, standIn);
    await assertKeyHidden(cdp, log);
    await checkSignedOutEndpoint(context, base);
    await checkLeaving(context, standIn, base);
  });

  await withCallApp(context, "", async ({ standIn }) => {
    await click(cdp, CALL.start);
    await waitForPresent(cdp, CALL.line, "the no-key line");
    await assertEnded(cdp, /not set up on this server/, "no key");
    assertTrue(standIn.requests.length === 0, "a session was asked for without a key", null);
    await shot("no-key");
    await log("done-check 7: with no key on the server, the page says so");
  });
}
