let audio: HTMLAudioElement | null = null;
let loadedUrl: string | null = null;

function element(): HTMLAudioElement {
  if (!audio) {
    audio = new Audio();
    audio.setAttribute("aria-hidden", "true");
    document.body.appendChild(audio);
  }
  return audio;
}

export function preload(url: string): HTMLAudioElement {
  const el = element();
  if (loadedUrl !== url) {
    el.src = url;
    el.preload = "auto";
    loadedUrl = url;
  }
  return el;
}

export function play(url: string): void {
  const el = preload(url);
  el.currentTime = 0;
  el.muted = false;
  void el.play().catch(() => {});
}

export function playWithoutGesture(url: string): void {
  const el = preload(url);
  el.currentTime = 0;
  el.muted = true;
  void el
    .play()
    .catch(() => {})
    .finally(() => {
      el.muted = false;
    });
}

export function pause(): void {
  audio?.pause();
}
