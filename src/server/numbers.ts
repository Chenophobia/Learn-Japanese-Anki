import { type BrowserMessage, METRIC_PAGES } from "../shared/api.ts";

const PARTS = [
  "login_page",
  "page",
  "login",
  "map",
  "study",
  "rate",
  "practice",
  "stats",
  "talk",
  "audio",
  "other",
] as const;

type Part = (typeof PARTS)[number];

const ROUTE_PARTS = new Map<string, Part>([
  ["GET /login", "login_page"],
  ["GET /", "page"],
  ["GET /study", "page"],
  ["GET /practice", "page"],
  ["GET /talk", "page"],
  ["GET /stats", "page"],
  ["POST /api/login", "login"],
  ["GET /api/map", "map"],
  ["GET /api/study", "study"],
  ["POST /api/study/rate", "rate"],
  ["GET /api/practice", "practice"],
  ["GET /api/stats", "stats"],
  ["POST /api/talk/call", "talk"],
]);

export function partOf(method: string, pathname: string): Part {
  const verb = method === "HEAD" ? "GET" : method;
  if (verb === "GET" && pathname.startsWith("/audio/")) return "audio";
  return ROUTE_PARTS.get(`${verb} ${pathname}`) ?? "other";
}

function resultOf(status: number) {
  if (status >= 500) return "failed";
  return status >= 400 ? "refused" : "ok";
}

const byPart = PARTS.map((part) => `{part="${part}"}`);
const byPage = METRIC_PAGES.map((page) => `{page="${page}"}`);

const COUNTERS = {
  app_requests_total: PARTS.flatMap((part) =>
    ["ok", "refused", "failed"].map((result) => `{part="${part}",result="${result}"}`),
  ),
  app_request_seconds_total: byPart,
  app_slow_requests_total: byPart,
  app_pages_total: byPage,
  app_page_seconds_total: byPage,
  app_browser_errors_total: byPage,
};

export type Numbers = ReturnType<typeof createNumbers>;

export function createNumbers(version = "unknown") {
  const escaped = version.replace(/[\\"\n]/g, (char) => (char === "\n" ? "\\n" : `\\${char}`));
  const counts = new Map(
    Object.entries(COUNTERS).flatMap(([name, series]) =>
      series.map((labels): [string, number] => [`${name}${labels}`, 0]),
    ),
  );
  const add = (key: string, amount: number) => counts.set(key, (counts.get(key) ?? 0) + amount);

  return {
    answered(part: Part, status: number, seconds: number) {
      add(`app_requests_total{part="${part}",result="${resultOf(status)}"}`, 1);
      add(`app_request_seconds_total{part="${part}"}`, seconds);
      add(`app_slow_requests_total{part="${part}"}`, seconds > 1 ? 1 : 0);
    },
    browserMessage(message: BrowserMessage) {
      const labels = `{page="${message.page}"}`;
      if (message.kind === "fault") {
        add(`app_browser_errors_total${labels}`, 1);
        return;
      }
      add(`app_pages_total${labels}`, 1);
      add(`app_page_seconds_total${labels}`, message.seconds);
    },
    text(): string {
      const lines = [
        "# TYPE app_info gauge",
        `app_info{version="${escaped}"} 1`,
        "# TYPE app_memory_bytes gauge",
        `app_memory_bytes ${process.memoryUsage().rss}`,
      ];
      for (const [name, series] of Object.entries(COUNTERS)) {
        lines.push(`# TYPE ${name} counter`);
        for (const labels of series) {
          lines.push(`${name}${labels} ${counts.get(`${name}${labels}`)}`);
        }
      }
      return `${lines.join("\n")}\n`;
    },
  };
}
