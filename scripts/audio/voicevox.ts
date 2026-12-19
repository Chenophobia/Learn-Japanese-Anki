import { z } from "zod/mini";

const audioQuerySchema = z.looseObject({
  kana: z.string(),
  speedScale: z.number(),
  prePhonemeLength: z.number(),
});
export type AudioQuery = z.infer<typeof audioQuerySchema>;

const speakersSchema = z.array(
  z.object({ name: z.string(), styles: z.array(z.object({ id: z.number() })) }),
);

export async function fetchSpeakerName(baseUrl: string, speaker: number): Promise<string> {
  const res = await fetch(`${baseUrl}/speakers`);
  if (!res.ok) throw new Error(`VOICEVOX /speakers failed: ${res.status}`);
  const raw: unknown = await res.json();
  const speakers = speakersSchema.parse(raw);
  for (const entry of speakers) {
    if (entry.styles.some((style) => style.id === speaker)) return entry.name;
  }
  throw new Error(`VOICEVOX has no speaker with style id ${speaker}`);
}

export async function fetchAudioQuery(
  baseUrl: string,
  text: string,
  speaker: number,
): Promise<AudioQuery> {
  const url = `${baseUrl}/audio_query?text=${encodeURIComponent(text)}&speaker=${speaker}`;
  const res = await fetch(url, { method: "POST" });
  if (!res.ok) throw new Error(`VOICEVOX /audio_query failed: ${res.status}`);
  const raw: unknown = await res.json();
  const query = audioQuerySchema.safeParse(raw);
  if (!query.success) {
    throw new Error(`VOICEVOX /audio_query gave no reading (kana) for "${text}"`);
  }
  return query.data;
}

export async function fetchSynthesis(
  baseUrl: string,
  query: AudioQuery,
  speaker: number,
): Promise<Buffer> {
  const res = await fetch(`${baseUrl}/synthesis?speaker=${speaker}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(query),
  });
  if (!res.ok) throw new Error(`VOICEVOX /synthesis failed: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

export async function probeEngine(baseUrl: string): Promise<boolean> {
  try {
    const res = await fetch(`${baseUrl}/speakers`);
    return res.ok;
  } catch {
    return false;
  }
}
