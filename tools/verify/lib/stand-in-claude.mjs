import { createServer } from "node:http";

const REPLY_CHUNKS = ["いらっしゃいませ。", "こちらへ", "どうぞ。", "何に", "なさいますか。"];
const CHUNK_DELAY_MS = 250;

export const REVIEW_WITH_CORRECTIONS = {
  corrections: [
    {
      written: "わたし は がくせい です が",
      corrected: "わたしは がくせいです。",
      why: "The sentence doesn't need 「が」 at the end; drop it for a natural, complete sentence.",
    },
  ],
  newWords: [
    {
      text: "何になさいますか",
      reading: "なにになさいますか",
      meaning: "what would you like (polite)",
    },
  ],
  encouragement: "Nice work ordering in Japanese — keep practicing these polite forms!",
};

export const REVIEW_WITH_NOTHING_TO_CORRECT = {
  corrections: [],
  newWords: [],
  encouragement: "Great job — no mistakes to fix this time!",
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function writeReply(res, state) {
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
  for (const chunk of REPLY_CHUNKS) {
    res.write(
      `event: content_block_delta\ndata: ${JSON.stringify({
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text: chunk },
      })}\n\n`,
    );
    await sleep(CHUNK_DELAY_MS);
  }
  res.write(
    `event: content_block_stop\ndata: ${JSON.stringify({ type: "content_block_stop", index: 0 })}\n\n`,
  );
  res.write(
    `event: message_delta\ndata: ${JSON.stringify({
      type: "message_delta",
      delta: { stop_reason: "end_turn", stop_sequence: null },
      usage: { output_tokens: REPLY_CHUNKS.length },
    })}\n\n`,
  );
  res.write(`event: message_stop\ndata: ${JSON.stringify({ type: "message_stop" })}\n\n`);
  state.finishedAt = Date.now();
  res.end();
}

function writeMessageJson(res, review) {
  res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
  res.end(
    JSON.stringify({
      id: "msg_stand_in",
      type: "message",
      role: "assistant",
      model: "stand-in",
      content: [{ type: "text", text: JSON.stringify(review) }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 1, output_tokens: 1 },
    }),
  );
}

export async function startStandInClaude(review = REVIEW_WITH_CORRECTIONS) {
  const state = { finishedAt: 0 };
  const server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const raw = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (raw.stream === true) {
        res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8" });
        void writeReply(res, state);
        return;
      }
      writeMessageJson(res, review);
    });
  });

  const port = await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });

  return {
    url: `http://127.0.0.1:${port}`,
    finishedAt() {
      return state.finishedAt;
    },
    close() {
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
