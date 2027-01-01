import { createServer } from "node:http";
import { resolve } from "node:path";
import { db } from "./db/index.ts";
import { requestListener } from "./http/app.ts";
import { createErrorReporter } from "./http/error-reporter.ts";
import { startMetrics } from "./http/metrics.ts";
import { createNumbers } from "./numbers.ts";

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "0.0.0.0";
const numbers = createNumbers(process.env.APP_VERSION || "unknown");
const config = { clientDir: resolve(process.env.CLIENT_DIR ?? "build/client"), db, numbers };
startMetrics(process.env.METRICS_PORT, port, process.env.HOST, numbers);

const server = createServer(requestListener(config, createErrorReporter(process.env.ERROR_DSN)));

server.listen(port, host, () => {
  console.log(`learn-japanese on http://${host}:${port}`);
});
