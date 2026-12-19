import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ENCODE_ARGS = [
  "-hide_banner",
  "-loglevel",
  "error",
  "-y",
  "-ac",
  "1",
  "-c:a",
  "aac",
  "-b:a",
  "48k",
  "-f",
  "ipod",
];

export function encodeWavToM4a(wav: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const dir = mkdtempSync(join(tmpdir(), "lja-audio-"));
    const inPath = join(dir, "in.wav");
    const outPath = join(dir, "out.m4a");
    writeFileSync(inPath, wav);
    const child = spawn("ffmpeg", ["-i", inPath, ...ENCODE_ARGS, outPath]);
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", (err) => {
      rmSync(dir, { recursive: true, force: true });
      reject(err);
    });
    child.on("close", (code) => {
      if (code !== 0) {
        rmSync(dir, { recursive: true, force: true });
        reject(new Error(`ffmpeg exited ${code}: ${stderr}`));
        return;
      }
      const out = readFileSync(outPath);
      rmSync(dir, { recursive: true, force: true });
      resolve(out);
    });
  });
}

export function probeFfmpeg(): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn("ffmpeg", ["-version"]);
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
  });
}
