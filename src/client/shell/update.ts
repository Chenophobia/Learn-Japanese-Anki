import { callOpen } from "../call/liveCall.ts";
import { activityFlags } from "./activity-flags.ts";
import { ANSWER_LIMIT_MS } from "./readJson.ts";

const VERSIONED_FILES = 'script[src^="/assets/"], link[href^="/assets/"]';
const RELOADED_FOR_KEY = "learn-japanese:reloaded-for";
const BUSY_CHECK_MS = 250;

let latestCheck = 0;

function versionOf(page: Document): string {
  return [...page.querySelectorAll(VERSIONED_FILES)]
    .map((file) => file.getAttribute("src") ?? file.getAttribute("href"))
    .join(" ");
}

function busy(): boolean {
  return (
    activityFlags.ratingInFlight ||
    activityFlags.answerRevealed ||
    activityFlags.practiceRunning ||
    callOpen()
  );
}

async function fetchPage(): Promise<string> {
  const res = await fetch("/", {
    cache: "no-store",
    signal: AbortSignal.timeout(ANSWER_LIMIT_MS),
  });
  return res.ok ? res.text() : "";
}

async function newVersion(own: string): Promise<string | null> {
  const html = await fetchPage().catch(() => "");
  const served = versionOf(new DOMParser().parseFromString(html, "text/html"));
  const nothingToDo = ["", own, window.sessionStorage.getItem(RELOADED_FOR_KEY)];
  return nothingToDo.includes(served) ? null : served;
}

async function moveToNewVersion(own: string): Promise<void> {
  let version = await newVersion(own);
  if (version === null) return;
  latestCheck += 1;
  const thisCheck = latestCheck;
  while (version !== null && thisCheck === latestCheck && busy()) {
    await new Promise((resolve) => window.setTimeout(resolve, BUSY_CHECK_MS));
    if (!busy()) version = await newVersion(own);
  }
  if (version === null || thisCheck !== latestCheck) return;
  window.sessionStorage.setItem(RELOADED_FOR_KEY, version);
  window.location.reload();
}

export function keepUpToDate(): void {
  const own = versionOf(document);
  const check = () => void moveToNewVersion(own);
  window.addEventListener("popstate", check);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) check();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") check();
  });
}
