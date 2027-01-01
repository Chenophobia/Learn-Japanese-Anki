import { type BrowserMessage, pageOf } from "../../shared/numbers.ts";
import { ANSWER_LIMIT_MS } from "./readJson.ts";

let unreported: string | null = window.location.pathname;

window.addEventListener(
  "popstate",
  () => {
    unreported = null;
  },
  { once: true },
);

function send(message: BrowserMessage): void {
  if (window.location.pathname === "/login") return;
  void fetch("/api/numbers", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(message),
    keepalive: true,
    signal: AbortSignal.timeout(ANSWER_LIMIT_MS),
  }).catch(() => undefined);
}

export function pageShown(): void {
  if (unreported === null) return;
  send({ kind: "page", page: pageOf(unreported), seconds: performance.now() / 1000 });
  unreported = null;
}

export function watchFaults(): void {
  const fault = () => send({ kind: "fault", page: pageOf(window.location.pathname) });
  window.addEventListener("error", fault);
  window.addEventListener("unhandledrejection", fault);
}
