import { createServer, type Server, type ServerResponse } from "node:http";

export type StandInVoicevoxBehavior = { kind: "ok" } | { kind: "error" };

export type StandInVoicevoxRequest = { path: string; body: unknown };

export type StandInVoicevoxOptions = { name?: string; speakerId?: number };

const DEFAULT_NAME = "Stand-in Voice";
const DEFAULT_SPEAKER_ID = 2;
const SYNTHESIS_BYTES = Buffer.from("stand-in-wav");

function sendJson(res: ServerResponse, body: unknown) {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

export async function startStandInVoicevox(options: StandInVoicevoxOptions = {}): Promise<{
  url: string;
  name: string;
  speakerId: number;
  requests: StandInVoicevoxRequest[];
  setBehavior(behavior: StandInVoicevoxBehavior): void;
  close(): Promise<void>;
}> {
  const name = options.name ?? DEFAULT_NAME;
  const speakerId = options.speakerId ?? DEFAULT_SPEAKER_ID;
  const requests: StandInVoicevoxRequest[] = [];
  let behavior: StandInVoicevoxBehavior = { kind: "ok" };

  function route(path: string, res: ServerResponse) {
    if (behavior.kind === "error") {
      res.writeHead(500, { "content-type": "text/plain" });
      res.end("stand-in error");
      return;
    }
    if (path === "/speakers") {
      sendJson(res, [{ name, styles: [{ id: speakerId }] }]);
      return;
    }
    if (path === "/audio_query") {
      sendJson(res, { kana: "スタンドイン", speedScale: 1, prePhonemeLength: 0.1 });
      return;
    }
    if (path === "/synthesis") {
      res.writeHead(200, { "content-type": "audio/wav" });
      res.end(SYNTHESIS_BYTES);
      return;
    }
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
  }

  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const path = new URL(req.url ?? "/", "http://localhost").pathname;
      const text = Buffer.concat(chunks).toString("utf8");
      const body: unknown = text ? JSON.parse(text) : undefined;
      requests.push({ path, body });
      route(path, res);
    });
  });

  const port = await new Promise<number>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string") {
        throw new Error("stand-in VOICEVOX server has no port");
      }
      resolve(address.port);
    });
  });

  return {
    url: `http://127.0.0.1:${port}`,
    name,
    speakerId,
    requests,
    setBehavior(next: StandInVoicevoxBehavior) {
      behavior = next;
    },
    close(): Promise<void> {
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
