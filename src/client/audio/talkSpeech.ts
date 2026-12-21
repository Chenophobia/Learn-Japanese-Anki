import { pause, play } from "./player.ts";

type SpeechItem = { turnId: number; index: number; text: string };

type SpeechQueueCallbacks = {
  onSpeaking: (item: SpeechItem | null) => void;
  onUnavailable: () => void;
};

export type SpeechQueue = {
  enqueue: (item: SpeechItem) => void;
  stopAll: () => void;
};

export function createSpeechQueue(callbacks: SpeechQueueCallbacks): SpeechQueue {
  const pending: SpeechItem[] = [];
  let fetching: AbortController | null = null;
  let playback: { resolve: () => void; url: string } | null = null;
  let running = false;

  function endPlayback(): void {
    if (playback === null) return;
    const { resolve, url } = playback;
    playback = null;
    URL.revokeObjectURL(url);
    resolve();
  }

  function playToEnd(url: string): Promise<void> {
    return new Promise((resolve) => {
      playback = { resolve, url };
      play(url, endPlayback);
    });
  }

  async function speak(item: SpeechItem): Promise<void> {
    const controller = new AbortController();
    fetching = controller;
    try {
      let response: Response;
      try {
        response = await fetch("/api/talk/speech", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: item.text }),
          signal: controller.signal,
        });
      } catch {
        if (!controller.signal.aborted) callbacks.onUnavailable();
        return;
      }
      if (controller.signal.aborted) return;
      if (!response.ok) {
        callbacks.onUnavailable();
        return;
      }
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      callbacks.onSpeaking(item);
      await playToEnd(URL.createObjectURL(blob));
    } finally {
      fetching = null;
    }
  }

  async function drain(): Promise<void> {
    running = true;
    let next = pending.shift();
    while (next !== undefined) {
      await speak(next);
      if (!running) return;
      next = pending.shift();
    }
    running = false;
    callbacks.onSpeaking(null);
  }

  function enqueue(item: SpeechItem): void {
    pending.push(item);
    if (!running) void drain();
  }

  function stopAll(): void {
    pending.length = 0;
    running = false;
    fetching?.abort();
    fetching = null;
    pause();
    endPlayback();
    callbacks.onSpeaking(null);
  }

  return { enqueue, stopAll };
}
