import { createServer, type Server, type ServerResponse } from "node:http";

export type StandInBehavior =
  | { kind: "reply"; chunks: readonly string[]; stopReason?: "refusal" | "max_tokens" }
  | { kind: "error" };

const DEFAULT_BEHAVIOR: StandInBehavior = { kind: "reply", chunks: ["こんにちは"] };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function writeReply(
  res: ServerResponse,
  chunks: readonly string[],
  stopReason: "end_turn" | "refusal" | "max_tokens",
) {
  res.write(
    `event: message_start\ndata: ${JSON.stringify({
      type: "message_start",
      message: {
        id: "msg_stand_in",
        type: "message",
        role: "assistant",
        model: "stand-in",
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 0 },
      },
    })}\n\n`,
  );
  res.write(
    `event: content_block_start\ndata: ${JSON.stringify({
      type: "content_block_start",
      index: 0,
      content_block: { type: "text", text: "" },
    })}\n\n`,
  );
  for (const chunk of chunks) {
    res.write(
      `event: content_block_delta\ndata: ${JSON.stringify({
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text: chunk },
      })}\n\n`,
    );
    await sleep(5);
  }
  res.write(
    `event: content_block_stop\ndata: ${JSON.stringify({ type: "content_block_stop", index: 0 })}\n\n`,
  );
  res.write(
    `event: message_delta\ndata: ${JSON.stringify({
      type: "message_delta",
      delta: { stop_reason: stopReason, stop_sequence: null },
      usage: { output_tokens: chunks.length },
    })}\n\n`,
  );
  res.write(`event: message_stop\ndata: ${JSON.stringify({ type: "message_stop" })}\n\n`);
  res.end();
}

function writeError(res: ServerResponse) {
  res.write(
    `event: error\ndata: ${JSON.stringify({
      type: "error",
      error: { type: "overloaded_error", message: "stand-in: overloaded" },
    })}\n\n`,
  );
  res.end();
}

function writeMessageJson(
  res: ServerResponse,
  chunks: readonly string[],
  stopReason: "end_turn" | "refusal" | "max_tokens",
) {
  res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
  res.end(
    JSON.stringify({
      id: "msg_stand_in",
      type: "message",
      role: "assistant",
      model: "stand-in",
      content: [{ type: "text", text: chunks.join("") }],
      stop_reason: stopReason,
      stop_sequence: null,
      usage: { input_tokens: 1, output_tokens: chunks.length },
    }),
  );
}

function writeErrorJson(res: ServerResponse) {
  res.writeHead(529, { "content-type": "application/json; charset=utf-8" });
  res.end(
    JSON.stringify({
      type: "error",
      error: { type: "overloaded_error", message: "stand-in: overloaded" },
    }),
  );
}

function requestWantsStream(raw: unknown): boolean {
  if (typeof raw !== "object" || raw === null) return false;
  if (!("stream" in raw)) return false;
  return raw.stream === true;
}

export async function startStandInClaude(): Promise<{
  url: string;
  requests: unknown[];
  setBehavior(behavior: StandInBehavior): void;
  close(): Promise<void>;
}> {
  const requests: unknown[] = [];
  let behavior = DEFAULT_BEHAVIOR;

  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const raw: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      requests.push(raw);

      if (requestWantsStream(raw)) {
        res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8" });
        if (behavior.kind === "error") {
          writeError(res);
          return;
        }
        void writeReply(res, behavior.chunks, behavior.stopReason ?? "end_turn");
        return;
      }

      if (behavior.kind === "error") {
        writeErrorJson(res);
        return;
      }
      writeMessageJson(res, behavior.chunks, behavior.stopReason ?? "end_turn");
    });
  });

  const port = await new Promise<number>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string") {
        throw new Error("stand-in Claude server has no port");
      }
      resolve(address.port);
    });
  });

  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    setBehavior(next: StandInBehavior) {
      behavior = next;
    },
    close(): Promise<void> {
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
