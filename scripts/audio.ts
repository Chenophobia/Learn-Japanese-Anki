import { curriculum } from "../src/server/seed/index.ts";
import { collectCardTexts } from "./audio/cards.ts";
import { encodeWavToM4a, probeFfmpeg } from "./audio/encode.ts";
import { generateAudio, generateSamples } from "./audio/generate.ts";

const voicevoxUrl = process.env.VOICEVOX_URL ?? "http://127.0.0.1:50021";
const speaker = Number(process.env.VOICEVOX_SPEAKER ?? "2");
const overridesPath = "scripts/audio-overrides.json";
const cardTexts = collectCardTexts(curriculum);

async function runDefault(): Promise<void> {
  const result = await generateAudio({
    voicevoxUrl,
    speaker,
    audioDir: "static/audio",
    overridesPath,
    reviewPath: "audio-review.csv",
    cardTexts,
    encode: encodeWavToM4a,
    probeFfmpeg,
  });
  if (!result.ok) {
    console.error(result.reason);
    process.exit(1);
  }
  console.log(`${result.made} made, ${result.skipped} skipped`);
}

async function runSample(): Promise<void> {
  const speakers = (process.env.VOICEVOX_SAMPLE_SPEAKERS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0)
    .map(Number);
  if (speakers.length === 0) {
    console.error("Set VOICEVOX_SAMPLE_SPEAKERS to a comma-separated list of style ids.");
    process.exit(1);
  }
  const result = await generateSamples({
    voicevoxUrl,
    speakers,
    sampleDir: "audio-samples",
    overridesPath,
    cardTexts,
    encode: encodeWavToM4a,
    probeFfmpeg,
  });
  if (!result.ok) {
    console.error(result.reason);
    process.exit(1);
  }
  console.log(`${result.made} made, ${result.skipped} skipped`);
}

await (process.argv.includes("--sample") ? runSample() : runDefault());
