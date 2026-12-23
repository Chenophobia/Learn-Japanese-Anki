import { createServer } from "node:http";
import { CdpSession, sleep } from "./cdp.mjs";
import { openIsolatedTab } from "./harness.mjs";

const FAILURES = {
  "no-credit": {
    status: 429,
    body: {
      error: {
        code: "project_spend_limit_exceeded",
        type: "invalid_request_error",
        message: "Your project has reached its spend limit.",
      },
    },
  },
  down: { status: 500, body: { error: { code: null, type: "server_error", message: "Oops." } } },
};

const NO_ADDRESS = {
  status: 400,
  body: { error: { code: "no_address", type: "invalid_request_error", message: "No address." } },
};

export function meterFor(context, stream) {
  const analyser = context.createAnalyser();
  analyser.fftSize = 32768;
  context.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  return () => {
    analyser.getFloatTimeDomainData(samples);
    return Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
  };
}

function createPartner() {
  const sound = new AudioContext();
  const tone = sound.createOscillator();
  const volume = sound.createGain();
  const voice = sound.createMediaStreamDestination();
  tone.frequency.value = 440;
  volume.gain.value = 0;
  tone.connect(volume).connect(voice);
  tone.start();
  let call = null;

  function emit(event) {
    call.channel.send(JSON.stringify({ event_id: "evt_stand_in", ...event }));
  }

  function speak(ms) {
    const speakingCall = call;
    const until = Date.now() + ms;
    volume.gain.value = 0.3;
    const timer = setInterval(() => {
      const channelOpen = speakingCall.channel.readyState === "open";
      if (channelOpen && speakingCall === call && Date.now() < until) {
        emit({ type: "session.output_transcript.delta", delta: "こんにちは" });
        return;
      }
      clearInterval(timer);
      volume.gain.value = 0;
    }, 250);
  }

  function receive(current, event) {
    current.events.push(event);
    if (event.type === "session.close") {
      emit({ type: "session.closed", reason: "close_requested" });
    }
  }

  function listenOn(current, channel, greets) {
    let started = false;
    function start() {
      if (started) return;
      started = true;
      emit({ type: "session.started", session: {} });
      if (greets) speak(4000);
    }
    current.channel = channel;
    channel.addEventListener("open", start);
    channel.addEventListener("message", (message) => receive(current, JSON.parse(message.data)));
    if (channel.readyState === "open") start();
  }

  function listenTo(current, track) {
    const stream = new MediaStream([track]);
    current.sink = new Audio();
    current.sink.muted = true;
    current.sink.srcObject = stream;
    void current.sink.play();
    current.level = meterFor(sound, stream);
  }

  async function answer(sdp, greets) {
    call?.peer.close();
    const peer = new RTCPeerConnection();
    const current = { peer, channel: null, events: [], level: () => 0 };
    call = current;
    peer.addEventListener("track", ({ track }) => listenTo(current, track));
    peer.addEventListener("datachannel", ({ channel }) => listenOn(current, channel, greets));
    await peer.setRemoteDescription({ type: "offer", sdp });
    for (const track of voice.stream.getTracks()) peer.addTrack(track, voice.stream);
    await peer.setLocalDescription(await peer.createAnswer());
    await new Promise((resolve) => {
      const check = () => peer.iceGatheringState === "complete" && resolve();
      peer.addEventListener("icegatheringstatechange", check);
      check();
    });
    return peer.localDescription.sdp;
  }

  return {
    ready: () => sound.resume(),
    answer,
    emit,
    sendText: (text) => call.channel.send(text),
    speak,
    events: () => call.events,
    level: () => call.level(),
    connected: () =>
      call.peer.connectionState === "connected" && call.channel.readyState === "open",
    closeChannel: () => call.channel.close(),
    vanish: () => call.peer.close(),
  };
}

export async function startStandInOpenai(cdpPort) {
  const tab = await openIsolatedTab(cdpPort, CdpSession);
  const page = new CdpSession(tab.webSocketDebuggerUrl);
  await page.connect();
  await page.evalExpr(
    `window.meterFor = ${meterFor}; window.partner = (${createPartner})(); partner.ready()`,
    { userGesture: true },
  );

  const requests = [];
  const next = { failure: null, delayMs: 0 };

  async function answerFor({ session, transport }) {
    if (!transport.sdp.includes("a=candidate:")) return NO_ADDRESS;
    const failure = FAILURES[next.failure];
    if (failure) return failure;
    const greets = session.input.some((item) => item.role === "developer");
    const sdp = await page.evalExpr(`partner.answer(${JSON.stringify(transport.sdp)}, ${greets})`);
    const body = { session: { id: "live_stand_in" }, transport: { type: "webrtc", sdp } };
    return { status: 200, body };
  }

  async function respond(req, res) {
    let text = "";
    for await (const chunk of req.setEncoding("utf8")) text += chunk;
    const body = JSON.parse(text);
    requests.push({
      at: Date.now(),
      method: req.method,
      path: req.url,
      authorization: req.headers.authorization,
      body,
    });
    await sleep(next.delayMs);
    const reply = await answerFor(body);
    res.writeHead(reply.status, { "content-type": "application/json" });
    res.end(JSON.stringify(reply.body));
  }

  const server = createServer((req, res) => {
    respond(req, res).catch((err) => {
      console.error(`stand-in openai: ${err.message}`);
      res.writeHead(500).end();
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  return {
    url: `http://127.0.0.1:${server.address().port}/v1`,
    requests,
    next,
    partner: (expression) => page.evalExpr(`partner.${expression}`),
    close: async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      page.close();
      await tab.close();
    },
  };
}
