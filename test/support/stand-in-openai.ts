import { createServer } from "node:http";
import { portOf } from "../server/http/serve.ts";

type StandInRequest = { path: string; authorization: string | undefined; body: unknown };

export async function startStandInOpenai() {
  const requests: StandInRequest[] = [];
  let reply = { status: 200, body: "" };

  const server = createServer(async (req, res) => {
    const chunks: string[] = [];
    for await (const chunk of req.setEncoding("utf8")) chunks.push(String(chunk));
    const body: unknown = JSON.parse(chunks.join(""));
    requests.push({ path: req.url ?? "", authorization: req.headers.authorization, body });
    res.writeHead(reply.status, { "content-type": "application/json" });
    res.end(reply.body);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));

  return {
    url: `http://127.0.0.1:${portOf(server)}/v1`,
    requests,
    replyWith(status: number, body: unknown) {
      reply = { status, body: JSON.stringify(body) };
    },
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
}
