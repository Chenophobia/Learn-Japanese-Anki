import { createServer } from "node:http";

const SPEAKER_ID = 16;
const SPEAKER_NAME = "Verify Voice";

function silentWav() {
  const sampleRate = 8000;
  const samples = sampleRate / 4;
  const dataLength = samples * 2;
  const buffer = Buffer.alloc(44 + dataLength);
  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + dataLength, 4);
  buffer.write("WAVE", 8, "ascii");
  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(dataLength, 40);
  return buffer;
}

const SYNTHESIS_BYTES = silentWav();

function sendJson(res, body) {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

export async function startStandInVoicevox() {
  const requests = [];

  const server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const parsed = new URL(req.url ?? "/", "http://localhost");
      const path = parsed.pathname;
      requests.push({
        method: req.method,
        path,
        text: parsed.searchParams.get("text"),
        at: Date.now(),
      });
      if (path === "/speakers") {
        sendJson(res, [{ name: SPEAKER_NAME, styles: [{ id: SPEAKER_ID }] }]);
        return;
      }
      if (path === "/audio_query") {
        sendJson(res, { kana: "ベリファイ", speedScale: 1, prePhonemeLength: 0.1 });
        return;
      }
      if (path === "/synthesis") {
        res.writeHead(200, { "content-type": "audio/wav" });
        res.end(SYNTHESIS_BYTES);
        return;
      }
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("not found");
    });
  });

  const port = await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });

  return {
    url: `http://127.0.0.1:${port}`,
    speakerId: SPEAKER_ID,
    name: SPEAKER_NAME,
    requests,
    close() {
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
