type Vowel = "a" | "i" | "u" | "e" | "o";

const GROUPS: Array<[Vowel, string]> = [
  ["a", "あかさたなはまやらわがざだばぱゃぁゎ"],
  ["i", "いきしちにひみりぎじぢびぴぃ"],
  ["u", "うくすつぬふむゆるぐずづぶぷゔゅぅ"],
  ["e", "えけせてねへめれげぜでべぺぇ"],
  ["o", "おこそとのほもよろをごぞどぼぽょぉ"],
];

const VOWELS: Record<string, Vowel> = {};
for (const [vowel, chars] of GROUPS) {
  for (const char of chars) VOWELS[char] = vowel;
}

const BARE: Record<string, Vowel> = { あ: "a", い: "i", う: "u", え: "e", お: "o" };

function toHiragana(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    out += code >= 0x30a1 && code <= 0x30f6 ? String.fromCodePoint(code - 0x60) : ch;
  }
  return out;
}

function stripToKana(text: string): string {
  let out = "";
  for (const ch of text) {
    if (/[ぁ-ゖァ-ヶー]/.test(ch)) out += ch;
  }
  return out;
}

function shouldFold(vowel: Vowel, tracked: Vowel | null): boolean {
  if (tracked === null) return false;
  if (vowel === tracked) return true;
  if (tracked === "o") return vowel === "u" || vowel === "o";
  if (tracked === "e") return vowel === "i" || vowel === "e";
  return false;
}

export function normalizeKana(input: string): string {
  const hira = toHiragana(stripToKana(input));
  let tracked: Vowel | null = null;
  let out = "";
  for (const ch of hira) {
    if (ch === "ー") continue;
    if (ch === "ん" || ch === "っ") {
      out += ch;
      tracked = null;
      continue;
    }
    const bare = BARE[ch];
    if (bare !== undefined) {
      if (shouldFold(bare, tracked)) continue;
      out += ch;
      tracked = bare;
      continue;
    }
    out += ch;
    tracked = VOWELS[ch] ?? tracked;
  }
  return out;
}

export function kanaMatches(a: string, b: string): boolean {
  return normalizeKana(a) === normalizeKana(b);
}
