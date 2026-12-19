import assert from "node:assert/strict";
import { createServer } from "node:http";
import { describe, it } from "node:test";
import { fetchAudioQuery } from "../../../scripts/audio/voicevox.ts";
import { portOf } from "../../server/http/serve.ts";

async function withEngine<T>(body: string, run: (base: string) => Promise<T>): Promise<T> {
  const server = createServer((req, res) => {
    req.resume();
    res.setHeader("content-type", "application/json");
    res.end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = portOf(server);
  try {
    return await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe("fetchAudioQuery", () => {
  it("returns the engine reply when it has a reading", async () => {
    const body = JSON.stringify({ kana: "ニホンゴ", speedScale: 1, prePhonemeLength: 0.1 });
    const query = await withEngine(body, (base) => fetchAudioQuery(base, "日本語", 2));
    assert.equal(query.kana, "ニホンゴ");
  });

  it("fails for that text when the engine reply has no kana", async () => {
    const body = JSON.stringify({ speedScale: 1, prePhonemeLength: 0.1 });
    await assert.rejects(
      withEngine(body, (base) => fetchAudioQuery(base, "日本語", 2)),
      /gave no reading \(kana\) for "日本語"/,
    );
  });
});
