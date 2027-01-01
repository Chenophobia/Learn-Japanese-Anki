import { BROWSER_NUMBERS_PATH, type BrowserMessage } from "../../shared/api.ts";
import { ANSWER_LIMIT_MS } from "./readJson.ts";

let unreported: string | null = window.location.pathname;
let waitingForPaint = false;

const pages = new Map<string, BrowserMessage["page"]>([
  ["/", "map"],
  ["/study", "study"],
  ["/practice", "practice"],
  ["/talk", "talk"],
  ["/stats", "stats"],
]);

function pageOf(path: string): BrowserMessage["page"] {
  return pages.get(path) ?? "other";
}

window.addEventListener(
  "popstate",
  () => {
    unreported = null;
  },
  { once: true },
);

function send(message: BrowserMessage): void {
  if (window.location.pathname === "/login") return;
  void fetch(BROWSER_NUMBERS_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(message),
    keepalive: true,
    referrerPolicy: "origin",
    signal: AbortSignal.timeout(ANSWER_LIMIT_MS),
  }).catch(() => undefined);
}

export function pageShown(): void {
  if (unreported === null || waitingForPaint) return;
  waitingForPaint = true;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (unreported === null) return;
      send({ kind: "page", page: pageOf(unreported), seconds: performance.now() / 1000 });
      unreported = null;
    });
  });
}

export function watchFaults(): void {
  const fault = () => send({ kind: "fault", page: pageOf(window.location.pathname) });
  window.addEventListener("error", fault);
  window.addEventListener("unhandledrejection", fault);
}
