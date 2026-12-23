import {
  type CallEnd,
  type CallEvent,
  type CallState,
  callAnswerSchema,
  callFailureSchema,
  meansNoCredit,
  microphoneEnd,
  parseCallEvent,
  reachedLimit,
} from "../../shared/call.ts";
import { readJson } from "../shell/readJson.ts";

type ActiveCall = {
  end: (reason: CallEnd) => Promise<void>;
  setMuted: (muted: boolean) => void;
};

type Phase =
  | { kind: "asking"; pressedAt: number }
  | { kind: "connecting"; deadline: number }
  | { kind: "live"; startedAt: number; lastSpokenAt: number; partnerSpokeAt: number | null }
  | { kind: "over"; closed: Promise<void> };

type Answer = { kind: "answer"; sdp: string } | { kind: "refused"; end: CallEnd };

const TICK_MS = 250;
const SPEAKING_MS = 1500;
const QUESTION_LINE_AFTER_MS = 500;
const ANSWER_WAIT_MS = 60_000;
const GATHERING_WAIT_MS = 2000;
const FIRST_ADDRESS_TIMEOUT_MS = 10_000;
const START_TIMEOUT_MS = 20_000;
const DISCONNECTED_MS = 5000;
const CLOSE_WAIT_MS = 1500;
const ANSWER_YOURSELF = "Do not hand this over. Answer the learner yourself, right now.";

let active: ActiveCall | null = null;

export async function endActiveCall(): Promise<void> {
  await active?.end("hung-up");
}

export function callOpen(): boolean {
  return active !== null;
}

export function setCallMuted(muted: boolean): void {
  active?.setMuted(muted);
}

async function openMicrophone(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
}

function playStream(audio: HTMLAudioElement, stream: MediaStream): void {
  audio.srcObject = stream;
  void audio.play().catch(() => {});
}

function offerToSend(peer: RTCPeerConnection): Promise<string> {
  return new Promise((resolve) => {
    let waitedEnough = false;
    const check = () => {
      if (!waitedEnough && peer.iceGatheringState !== "complete") return;
      const sdp = peer.localDescription?.sdp;
      if (sdp?.includes("a=candidate:")) resolve(sdp);
    };
    peer.addEventListener("icegatheringstatechange", check);
    peer.addEventListener("icecandidate", check);
    window.setTimeout(() => {
      waitedEnough = true;
      check();
    }, GATHERING_WAIT_MS);
    check();
  });
}

async function requestAnswer(sdp: string): Promise<Answer> {
  const res = await fetch("/api/talk/call", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sdp }),
  });
  if (res.status === 401) {
    window.location.href = "/login";
    return { kind: "refused", end: "hung-up" };
  }
  if (!res.ok) return { kind: "refused", end: (await readJson(res, callFailureSchema)).error };
  return { kind: "answer", sdp: (await readJson(res, callAnswerSchema)).sdp };
}

export function startCall({
  audio,
  onState,
}: {
  audio: HTMLAudioElement;
  onState: (state: CallState) => void;
}): void {
  void endActiveCall();

  if (!navigator.mediaDevices) {
    onState({ kind: "over", end: "no-media-devices", seconds: null });
    return;
  }

  const microphone = openMicrophone();
  playStream(audio, new MediaStream());

  const peer = new RTCPeerConnection();
  const channel = peer.createDataChannel("oai-events");
  let phase: Phase = { kind: "asking", pressedAt: Date.now() };
  let tracks: MediaStreamTrack[] = [];
  let muted = false;
  let disconnectedAt: number | null = null;
  let screenLock: WakeLockSentinel | null = null;
  let published = "";

  function isOver(): boolean {
    return phase.kind === "over";
  }

  function stateAt(now: number, current: Exclude<Phase, { kind: "over" }>): CallState {
    switch (current.kind) {
      case "asking": {
        const unanswered = now - current.pressedAt >= QUESTION_LINE_AFTER_MS;
        return { kind: unanswered ? "asking" : "connecting", muted };
      }
      case "connecting":
        return { kind: "connecting", muted };
      case "live":
        return {
          kind: "live",
          muted,
          speaking: current.partnerSpokeAt !== null && now - current.partnerSpokeAt < SPEAKING_MS,
          seconds: Math.floor((now - current.startedAt) / 1000),
        };
    }
  }

  function publish(): void {
    if (phase.kind === "over") return;
    const state = stateAt(Date.now(), phase);
    const key = JSON.stringify(state);
    if (key === published) return;
    published = key;
    onState(state);
  }

  function send(event: object): void {
    if (channel.readyState === "open") channel.send(JSON.stringify(event));
  }

  async function closeSession(): Promise<void> {
    if (channel.readyState === "open") {
      const closed = new Promise<void>((resolve) => {
        channel.addEventListener("close", () => resolve());
        channel.addEventListener("message", (message) => {
          if (parseCallEvent(String(message.data))?.type === "session.closed") resolve();
        });
        window.setTimeout(resolve, CLOSE_WAIT_MS);
      });
      send({ type: "session.close" });
      await closed;
    }
    peer.close();
  }

  function applyMute(): void {
    for (const track of tracks) track.enabled = !muted;
  }

  function stopMicrophone(): void {
    for (const track of tracks) track.stop();
  }

  function end(reason: CallEnd): Promise<void> {
    if (phase.kind === "over") return phase.closed;
    const seconds =
      phase.kind === "live" ? Math.floor((Date.now() - phase.startedAt) / 1000) : null;
    stopMicrophone();
    const closed = closeSession().finally(() => {
      if (active === call) active = null;
    });
    phase = { kind: "over", closed };
    window.clearInterval(ticker);
    window.removeEventListener("pagehide", onPageHide);
    document.removeEventListener("visibilitychange", onVisibility);
    void screenLock?.release();
    audio.pause();
    audio.srcObject = null;
    onState({ kind: "over", end: reason, seconds });
    return closed;
  }

  function endBroken(): void {
    void end(phase.kind === "live" ? "lost" : "unavailable");
  }

  function onPageHide(): void {
    void end("hung-up");
  }

  async function keepScreenAwake(): Promise<void> {
    if (!("wakeLock" in navigator)) return;
    const lock = await navigator.wakeLock.request("screen").catch(() => null);
    if (isOver()) await lock?.release();
    else screenLock = lock;
  }

  function onVisibility(): void {
    if (document.visibilityState === "visible") void keepScreenAwake();
  }

  function tick(): void {
    const now = Date.now();
    if (disconnectedAt !== null && now - disconnectedAt >= DISCONNECTED_MS) {
      endBroken();
      return;
    }
    if (phase.kind === "asking") {
      if (now - phase.pressedAt >= ANSWER_WAIT_MS) void end("mic-unanswered");
      else publish();
      return;
    }
    if (phase.kind === "connecting") {
      if (now >= phase.deadline) endBroken();
      return;
    }
    const limit = phase.kind === "live" ? reachedLimit({ now, ...phase }) : null;
    if (limit === null) publish();
    else void end(limit);
  }

  function begin(): void {
    if (phase.kind !== "connecting") return;
    const now = Date.now();
    phase = { kind: "live", startedAt: now, lastSpokenAt: now, partnerSpokeAt: null };
    publish();
  }

  function heard(speaker: "learner" | "partner"): void {
    if (phase.kind !== "live") return;
    const now = Date.now();
    phase.lastSpokenAt = now;
    if (speaker === "partner") phase.partnerSpokeAt = now;
    publish();
  }

  function receive(event: CallEvent): void {
    switch (event.type) {
      case "session.started":
        begin();
        return;
      case "session.closed":
        if (event.reason === "expired") void end("time-limit");
        else if (event.reason === "content") void end("stopped");
        else endBroken();
        return;
      case "session.input_transcript.delta":
        heard("learner");
        return;
      case "session.output_transcript.delta":
        heard("partner");
        return;
      case "session.delegation.created":
        send({
          type: "session.instructions.append",
          delegation_id: event.delegation.id,
          content: ANSWER_YOURSELF,
        });
        return;
      case "error":
        if (meansNoCredit(event.error)) void end("no-credit");
    }
  }

  async function connect(): Promise<void> {
    const stream = await microphone.catch((error: unknown) => {
      void end(microphoneEnd(error));
      return null;
    });
    if (stream === null) return;
    tracks = stream.getTracks();
    if (isOver()) {
      stopMicrophone();
      return;
    }
    phase = { kind: "connecting", deadline: Date.now() + FIRST_ADDRESS_TIMEOUT_MS };
    publish();
    applyMute();
    for (const track of tracks) peer.addTrack(track, stream);
    await peer.setLocalDescription();
    if (isOver()) return;
    const offer = await offerToSend(peer);
    if (isOver()) return;
    phase = { kind: "connecting", deadline: Date.now() + START_TIMEOUT_MS };
    const answer = await requestAnswer(offer);
    if (isOver()) return;
    if (answer.kind === "refused") {
      void end(answer.end);
      return;
    }
    await peer.setRemoteDescription({ type: "answer", sdp: answer.sdp });
  }

  peer.addEventListener("track", (event) => {
    if (!isOver()) playStream(audio, event.streams[0] ?? new MediaStream([event.track]));
  });
  peer.addEventListener("connectionstatechange", () => {
    disconnectedAt = peer.connectionState === "disconnected" ? Date.now() : null;
    if (peer.connectionState === "failed") endBroken();
  });
  channel.addEventListener("close", endBroken);
  channel.addEventListener("message", (message) => {
    const event = isOver() ? null : parseCallEvent(String(message.data));
    if (event !== null) receive(event);
  });
  window.addEventListener("pagehide", onPageHide);
  document.addEventListener("visibilitychange", onVisibility);
  const ticker = window.setInterval(tick, TICK_MS);

  const call: ActiveCall = {
    end,
    setMuted: (next) => {
      muted = next;
      applyMute();
      publish();
    },
  };
  active = call;
  publish();
  void keepScreenAwake();
  void connect().catch(() => end("unavailable"));
}
