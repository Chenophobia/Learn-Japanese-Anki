import { existsSync, mkdirSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  type AudioQuery,
  fetchAudioQuery,
  fetchSpeakerName,
  fetchSynthesis,
  probeEngine,
} from "../../src/server/voicevox.ts";
import type { AudioManifest } from "../../src/shared/card-audio.ts";
import type { UnitKind } from "../../src/shared/cards.ts";
import type { CardText } from "./cards.ts";
import { fileNameFor } from "./hash.ts";
import { kanaMatches } from "./kana.ts";
import { loadOverrides, type Override } from "./overrides.ts";
import { type ReviewRow, writeReviewSheet } from "./review.ts";

const PRE_PHONEME_LENGTH = 0.3;
const FFMPEG_MISSING = "ffmpeg not found; install ffmpeg before recording.";

type Encoder = (wav: Buffer) => Promise<Buffer>;

export type GenerateDeps = {
  voicevoxUrl: string;
  speaker: number;
  audioDir: string;
  overridesPath: string;
  reviewPath: string;
  cardTexts: CardText[];
  encode: Encoder;
  probeFfmpeg: () => Promise<boolean>;
};

export type SampleDeps = {
  voicevoxUrl: string;
  speakers: number[];
  sampleDir: string;
  overridesPath: string;
  cardTexts: CardText[];
  encode: Encoder;
  probeFfmpeg: () => Promise<boolean>;
};

type GenerateResult = { ok: true; made: number; skipped: number } | { ok: false; reason: string };

function speedFor(kind: UnitKind): number {
  return kind === "grammar" ? 0.85 : 0.9;
}

function engineUnreachable(url: string): string {
  return `No VOICEVOX engine reachable at ${url}; nothing was written.`;
}

function resolveSendText(override: Override | undefined, text: string): string {
  return override?.kana ?? override?.text ?? text;
}

async function synthToFile(
  url: string,
  encode: Encoder,
  speaker: number,
  query: AudioQuery,
  speed: number,
  path: string,
): Promise<void> {
  query.speedScale = speed;
  query.prePhonemeLength = PRE_PHONEME_LENGTH;
  const wav = await fetchSynthesis(url, query, speaker);
  await writeFile(path, await encode(wav));
}

type Outcome = { made: boolean; filename: string; row: ReviewRow };

async function processCard(
  deps: GenerateDeps,
  overrides: Record<string, Override>,
  card: CardText,
): Promise<Outcome> {
  const speed = speedFor(card.kind);
  const override = overrides[card.text];
  const sendText = resolveSendText(override, card.text);
  const filename = fileNameFor(sendText, deps.speaker, speed, PRE_PHONEME_LENGTH);
  const path = join(deps.audioDir, filename);
  const baseNote: ReviewRow["note"] = override ? "override" : "ok";
  if (existsSync(path)) {
    return {
      made: false,
      filename,
      row: { kind: card.kind, text: card.text, engineSaid: "", note: baseNote },
    };
  }
  const query = await fetchAudioQuery(deps.voicevoxUrl, sendText, deps.speaker);
  let finalQuery = query;
  let note: ReviewRow["note"] = baseNote;
  if (
    card.kind === "vocab" &&
    !override &&
    card.reading &&
    !kanaMatches(query.kana, card.reading)
  ) {
    finalQuery = await fetchAudioQuery(deps.voicevoxUrl, card.reading, deps.speaker);
    note = "fallback";
  }
  await synthToFile(deps.voicevoxUrl, deps.encode, deps.speaker, finalQuery, speed, path);
  return {
    made: true,
    filename,
    row: { kind: card.kind, text: card.text, engineSaid: finalQuery.kana, note },
  };
}

export async function generateAudio(deps: GenerateDeps): Promise<GenerateResult> {
  if (!(await deps.probeFfmpeg())) return { ok: false, reason: FFMPEG_MISSING };
  if (!(await probeEngine(deps.voicevoxUrl))) {
    return { ok: false, reason: engineUnreachable(deps.voicevoxUrl) };
  }
  const voice = await fetchSpeakerName(deps.voicevoxUrl, deps.speaker);
  const overrides = loadOverrides(deps.overridesPath);
  const recordings: Record<string, string> = {};
  const rows: ReviewRow[] = [];
  let made = 0;
  let skipped = 0;
  for (const card of deps.cardTexts) {
    const outcome = await processCard(deps, overrides, card);
    recordings[card.text] = outcome.filename;
    rows.push(outcome.row);
    if (outcome.made) made += 1;
    else skipped += 1;
  }
  const manifest: AudioManifest = { voice, recordings };
  await writeFile(join(deps.audioDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  await writeReviewSheet(deps.reviewPath, rows);
  return { ok: true, made, skipped };
}

function pickSamples(cardTexts: CardText[]): CardText[] {
  const kinds: UnitKind[] = ["kana", "kanji", "vocab", "grammar"];
  return kinds.flatMap((kind) => cardTexts.filter((card) => card.kind === kind).slice(0, 3));
}

function sanitizeName(name: string): string {
  return name.replace(/[^\p{L}\p{N}_-]+/gu, "-");
}

function sampleFileName(speaker: number, name: string, text: string): string {
  return `${speaker}-${sanitizeName(name)}__${text.replace(/[/\\]/g, "")}.m4a`;
}

async function makeSample(
  deps: SampleDeps,
  overrides: Record<string, Override>,
  speaker: number,
  name: string,
  card: CardText,
): Promise<boolean> {
  const path = join(deps.sampleDir, sampleFileName(speaker, name, card.text));
  if (existsSync(path)) return false;
  const sendText = resolveSendText(overrides[card.text], card.text);
  const query = await fetchAudioQuery(deps.voicevoxUrl, sendText, speaker);
  await synthToFile(deps.voicevoxUrl, deps.encode, speaker, query, speedFor(card.kind), path);
  return true;
}

export async function generateSamples(deps: SampleDeps): Promise<GenerateResult> {
  if (!(await deps.probeFfmpeg())) return { ok: false, reason: FFMPEG_MISSING };
  if (!(await probeEngine(deps.voicevoxUrl))) {
    return { ok: false, reason: engineUnreachable(deps.voicevoxUrl) };
  }
  mkdirSync(deps.sampleDir, { recursive: true });
  const overrides = loadOverrides(deps.overridesPath);
  const samples = pickSamples(deps.cardTexts);
  let made = 0;
  let skipped = 0;
  for (const speaker of deps.speakers) {
    const name = await fetchSpeakerName(deps.voicevoxUrl, speaker);
    for (const card of samples) {
      if (await makeSample(deps, overrides, speaker, name, card)) made += 1;
      else skipped += 1;
    }
  }
  return { ok: true, made, skipped };
}
