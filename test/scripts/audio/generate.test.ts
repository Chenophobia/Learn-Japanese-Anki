import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { CardText } from "../../../scripts/audio/cards.ts";
import {
  type GenerateDeps,
  generateAudio,
  generateSamples,
  type SampleDeps,
} from "../../../scripts/audio/generate.ts";
import { portOf } from "../../server/http/serve.ts";

type Speaker = { name: string; id: number };
type Engine = { base: string; close: () => Promise<void>; queries: string[] };

const SPEAKERS: Speaker[] = [
  { name: "TestVoice", id: 2 },
  { name: "OtherVoice", id: 3 },
];

const fakeEncode = async (wav: Buffer): Promise<Buffer> => Buffer.from(`m4a:${wav.length}`);
const okFfmpeg = async (): Promise<boolean> => true;

function speakersBody(): string {
  return JSON.stringify(SPEAKERS.map((s) => ({ name: s.name, styles: [{ id: s.id }] })));
}

async function startEngine(kanaFor: (text: string) => string): Promise<Engine> {
  const queries: string[] = [];
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "", "http://engine");
    req.resume();
    if (url.pathname === "/speakers") {
      res.setHeader("content-type", "application/json");
      res.end(speakersBody());
      return;
    }
    if (url.pathname === "/audio_query") {
      const text = url.searchParams.get("text") ?? "";
      queries.push(text);
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ kana: kanaFor(text), speedScale: 1, prePhonemeLength: 0.1 }));
      return;
    }
    res.end(Buffer.from("fake-wav"));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const port = portOf(server);
  return {
    base: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((done) => server.close(() => done())),
    queries,
  };
}

function tmp(): string {
  return mkdtempSync(join(tmpdir(), "lja-audio-test-"));
}

function deps(
  base: string,
  dir: string,
  cardTexts: CardText[],
  overridesPath?: string,
): GenerateDeps {
  return {
    voicevoxUrl: base,
    speaker: 2,
    audioDir: dir,
    overridesPath: overridesPath ?? join(dir, "no-overrides.json"),
    reviewPath: join(dir, "review.csv"),
    cardTexts,
    encode: fakeEncode,
    probeFfmpeg: okFfmpeg,
  };
}

describe("generateAudio", () => {
  it("writes one m4a per text plus a manifest and review sheet, with the engine's voice name", async () => {
    const dir = tmp();
    const engine = await startEngine((text) => (text === "水" ? "ミズ" : "テスト"));
    const cards: CardText[] = [
      { kind: "kana", text: "あ", reading: null },
      { kind: "kanji", text: "日本", reading: null },
      { kind: "vocab", text: "水", reading: "みず" },
      { kind: "grammar", text: "食べてから歯を磨きます。", reading: null },
    ];
    const result = await generateAudio(deps(engine.base, dir, cards));
    await engine.close();
    assert.ok(result.ok);
    assert.equal(result.made, 4);
    assert.equal(result.skipped, 0);
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
    assert.equal(manifest.voice, "TestVoice");
    assert.equal(Object.keys(manifest.recordings).length, 4);
    for (const text of ["あ", "日本", "水", "食べてから歯を磨きます。"]) {
      const file = readFileSync(join(dir, manifest.recordings[text]), "utf8");
      assert.ok(file.startsWith("m4a:"));
    }
    const review = readFileSync(join(dir, "review.csv"), "utf8");
    assert.ok(review.startsWith("kind,text,engineSaid,note\n"));
    assert.equal(review.trim().split("\n").length, 5);
  });

  it("needs no fallback when the engine kana matches the reading, and falls back when it does not", async () => {
    const dir = tmp();
    const engine = await startEngine((text) => {
      if (text === "水") return "ミズ";
      if (text === "起きる") return "オキマス";
      if (text === "おきる") return "オキル";
      return "テスト";
    });
    const cards: CardText[] = [
      { kind: "vocab", text: "水", reading: "みず" },
      { kind: "vocab", text: "起きる", reading: "おきる" },
    ];
    const result = await generateAudio(deps(engine.base, dir, cards));
    await engine.close();
    assert.ok(result.ok);
    const review = readFileSync(join(dir, "review.csv"), "utf8");
    assert.ok(review.includes("vocab,水,ミズ,ok"));
    assert.ok(review.includes("vocab,起きる,オキル,fallback"));
    assert.ok(engine.queries.includes("起きる"));
    assert.ok(engine.queries.includes("おきる"));
  });

  it("sends an override's text to the engine instead of the card text", async () => {
    const dir = tmp();
    const overridesPath = join(dir, "overrides.json");
    writeFileSync(overridesPath, JSON.stringify({ ん: { text: "んん" } }));
    const engine = await startEngine((text) => (text === "んん" ? "ンン" : "テスト"));
    const cards: CardText[] = [{ kind: "kana", text: "ん", reading: null }];
    const result = await generateAudio(deps(engine.base, dir, cards, overridesPath));
    await engine.close();
    assert.ok(result.ok);
    assert.ok(engine.queries.includes("んん"));
    assert.ok(!engine.queries.includes("ん"));
    const review = readFileSync(join(dir, "review.csv"), "utf8");
    assert.ok(review.includes("kana,ん,ンン,override"));
  });

  it("makes nothing on a rerun, and a new voice adds files without deleting the old ones", async () => {
    const dir = tmp();
    const engine = await startEngine((text) => (text === "水" ? "ミズ" : "テスト"));
    const cards: CardText[] = [
      { kind: "kana", text: "あ", reading: null },
      { kind: "vocab", text: "水", reading: "みず" },
    ];
    const first = await generateAudio(deps(engine.base, dir, cards));
    assert.ok(first.ok);
    assert.equal(first.made, 2);
    const afterFirst = readdirSync(dir).filter((f) => f.endsWith(".m4a"));

    const rerun = await generateAudio(deps(engine.base, dir, cards));
    assert.ok(rerun.ok);
    assert.equal(rerun.made, 0);
    assert.equal(rerun.skipped, 2);

    const otherVoice = await generateAudio({ ...deps(engine.base, dir, cards), speaker: 3 });
    await engine.close();
    assert.ok(otherVoice.ok);
    assert.equal(otherVoice.made, 2);
    const afterThird = readdirSync(dir).filter((f) => f.endsWith(".m4a"));
    for (const file of afterFirst) assert.ok(afterThird.includes(file));
    assert.equal(afterThird.length, afterFirst.length + 2);
  });

  it("stops without writing when ffmpeg is missing", async () => {
    const dir = tmp();
    const engine = await startEngine(() => "テスト");
    const cards: CardText[] = [{ kind: "kana", text: "あ", reading: null }];
    const result = await generateAudio({
      ...deps(engine.base, dir, cards),
      probeFfmpeg: async () => false,
    });
    await engine.close();
    assert.ok(!result.ok);
    assert.match(result.reason, /ffmpeg/);
    assert.equal(readdirSync(dir).length, 0);
  });

  it("stops without writing when no engine is reachable", async () => {
    const dir = tmp();
    const engine = await startEngine(() => "テスト");
    const base = engine.base;
    await engine.close();
    const cards: CardText[] = [{ kind: "kana", text: "あ", reading: null }];
    const result = await generateAudio(deps(base, dir, cards));
    assert.ok(!result.ok);
    assert.match(result.reason, /engine/i);
    assert.equal(readdirSync(dir).length, 0);
  });
});

describe("generateSamples", () => {
  it("writes voice-and-text named samples into its own folder and no manifest", async () => {
    const sampleDir = tmp();
    const engine = await startEngine(() => "テスト");
    const cards: CardText[] = [
      { kind: "kana", text: "あ", reading: null },
      { kind: "kanji", text: "日本", reading: null },
      { kind: "vocab", text: "水", reading: "みず" },
      { kind: "grammar", text: "食べます。", reading: null },
    ];
    const sampleDeps: SampleDeps = {
      voicevoxUrl: engine.base,
      speakers: [2, 3],
      sampleDir,
      overridesPath: join(sampleDir, "no-overrides.json"),
      cardTexts: cards,
      encode: fakeEncode,
      probeFfmpeg: okFfmpeg,
    };
    const result = await generateSamples(sampleDeps);
    await engine.close();
    assert.ok(result.ok);
    assert.equal(result.made, 8);
    const files = readdirSync(sampleDir);
    assert.ok(files.every((f) => f.endsWith(".m4a")));
    assert.ok(files.some((f) => f.startsWith("2-TestVoice__")));
    assert.ok(files.some((f) => f.startsWith("3-OtherVoice__")));
    assert.ok(!files.includes("manifest.json"));
  });
});
