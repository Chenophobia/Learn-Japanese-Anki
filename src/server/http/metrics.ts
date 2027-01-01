import { existsSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { Numbers } from "../numbers.ts";

export function startMetrics(
  portSetting: string | undefined,
  appPort: number,
  numbers: Numbers,
): Server | null {
  if (!portSetting) return null;
  const port = Number(portSetting);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    console.error("METRICS_PORT is not a port number, so no numbers are served");
    return null;
  }
  if (port === appPort) {
    console.error("METRICS_PORT is the app's own port, so no numbers are served");
    return null;
  }
  const server = createServer((req, res) => {
    if (req.method !== "GET" || req.url !== "/metrics") {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": "text/plain; version=0.0.4; charset=utf-8" });
    res.end(numbers.text());
  });
  server.on("error", (error) => console.error(`metrics: ${error.message}`));
  server.listen(port, existsSync("/.dockerenv") ? "0.0.0.0" : "127.0.0.1");
  return server;
}
