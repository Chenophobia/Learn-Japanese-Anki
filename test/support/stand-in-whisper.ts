import { createServer, type IncomingMessage, type Server } from "node:http";

export type StandInWhisperBehavior =
  | { kind: "reply"; text: string }
  | { kind: "status"; status: number };

export type StandInWhisperRequest = {
  language: FormDataEntryValue | null;
  responseFormat: FormDataEntryValue | null;
  hasFile: boolean;
};

const DEFAULT_BEHAVIOR: StandInWhisperBehavior = { kind: "reply", text: "こんにちは" };

async function readForm(req: IncomingMessage): Promise<StandInWhisperRequest> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    if (Buffer.isBuffer(chunk)) chunks.push(chunk);
  }
  const body = new Uint8Array(Buffer.concat(chunks));
  const contentType = req.headers["content-type"] ?? "";
  const form = await new Request("http://stand-in-whisper", {
    method: "POST",
    headers: { "content-type": contentType },
    body,
  }).formData();
  const file = form.get("file");
  return {
    language: form.get("language"),
    responseFormat: form.get("response_format"),
    hasFile: file instanceof Blob,
  };
}

export async function startStandInWhisper(): Promise<{
  url: string;
  requests: StandInWhisperRequest[];
  setBehavior(behavior: StandInWhisperBehavior): void;
  close(): Promise<void>;
}> {
  const requests: StandInWhisperRequest[] = [];
  let behavior = DEFAULT_BEHAVIOR;

  const server: Server = createServer((req, res) => {
    void readForm(req).then((parsed) => {
      requests.push(parsed);
      if (behavior.kind === "status") {
        res.writeHead(behavior.status, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: "stand-in whisper failure" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ text: behavior.text }));
    });
  });

  const port = await new Promise<number>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string") {
        throw new Error("stand-in Whisper server has no port");
      }
      resolve(address.port);
    });
  });

  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    setBehavior(next: StandInWhisperBehavior) {
      behavior = next;
    },
    close(): Promise<void> {
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
