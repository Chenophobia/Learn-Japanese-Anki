import { z } from "zod/mini";

export const MAX_CLIP_BYTES = 2 * 1024 * 1024;

const whisperReplySchema = z.object({ text: z.string() });

export function whisperUrl(): string | undefined {
  return process.env.WHISPER_URL;
}

export async function transcribe(options: {
  url: string;
  bytes: Buffer;
  contentType: string;
}): Promise<{ ok: true; text: string } | { ok: false }> {
  try {
    const form = new FormData();
    const view = new Uint8Array(options.bytes);
    form.append("file", new Blob([view], { type: options.contentType }), "clip");
    form.append("language", "ja");
    form.append("response_format", "json");
    const res = await fetch(`${options.url}/inference`, { method: "POST", body: form });
    if (!res.ok) return { ok: false };
    const raw: unknown = await res.json();
    const parsed = whisperReplySchema.safeParse(raw);
    if (!parsed.success) return { ok: false };
    return { ok: true, text: parsed.data.text.trim() };
  } catch {
    return { ok: false };
  }
}
