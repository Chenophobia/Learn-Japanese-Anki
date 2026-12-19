const KEY = "learn-japanese:auto-play-sound";

export function readAutoPlaySound(): boolean {
  return window.localStorage.getItem(KEY) !== "false";
}

export function writeAutoPlaySound(value: boolean): void {
  window.localStorage.setItem(KEY, String(value));
}
