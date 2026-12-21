import { createServer } from "node:http";

const REPLY_TEXT = "すみません、みずをください。";
const REPLY_DELAY_MS = 500;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function startStandInWhisper() {
  const server = createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      void sleep(REPLY_DELAY_MS).then(() => {
        res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ text: REPLY_TEXT }));
      });
    });
  });

  const port = await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });

  return {
    url: `http://127.0.0.1:${port}`,
    text: REPLY_TEXT,
    close() {
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
