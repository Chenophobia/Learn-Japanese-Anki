const hiraganaDigraphs: Record<string, string> = {
  きゃ: "kya",
  きゅ: "kyu",
  きょ: "kyo",
  ぎゃ: "gya",
  ぎゅ: "gyu",
  ぎょ: "gyo",
  しゃ: "sha",
  しゅ: "shu",
  しょ: "sho",
  じゃ: "ja",
  じゅ: "ju",
  じょ: "jo",
  ちゃ: "cha",
  ちゅ: "chu",
  ちょ: "cho",
  にゃ: "nya",
  にゅ: "nyu",
  にょ: "nyo",
  ひゃ: "hya",
  ひゅ: "hyu",
  ひょ: "hyo",
  びゃ: "bya",
  びゅ: "byu",
  びょ: "byo",
  ぴゃ: "pya",
  ぴゅ: "pyu",
  ぴょ: "pyo",
  みゃ: "mya",
  みゅ: "myu",
  みょ: "myo",
  りゃ: "rya",
  りゅ: "ryu",
  りょ: "ryo",
  ぢゃ: "ja",
  ぢゅ: "ju",
  ぢょ: "jo",
};

const hiraganaMonographs: Record<string, string> = {
  あ: "a",
  い: "i",
  う: "u",
  え: "e",
  お: "o",
  か: "ka",
  き: "ki",
  く: "ku",
  け: "ke",
  こ: "ko",
  が: "ga",
  ぎ: "gi",
  ぐ: "gu",
  げ: "ge",
  ご: "go",
  さ: "sa",
  し: "shi",
  す: "su",
  せ: "se",
  そ: "so",
  ざ: "za",
  じ: "ji",
  ず: "zu",
  ぜ: "ze",
  ぞ: "zo",
  た: "ta",
  ち: "chi",
  つ: "tsu",
  て: "te",
  と: "to",
  だ: "da",
  ぢ: "ji",
  づ: "zu",
  で: "de",
  ど: "do",
  な: "na",
  に: "ni",
  ぬ: "nu",
  ね: "ne",
  の: "no",
  は: "ha",
  ひ: "hi",
  ふ: "fu",
  へ: "he",
  ほ: "ho",
  ば: "ba",
  び: "bi",
  ぶ: "bu",
  べ: "be",
  ぼ: "bo",
  ぱ: "pa",
  ぴ: "pi",
  ぷ: "pu",
  ぺ: "pe",
  ぽ: "po",
  ま: "ma",
  み: "mi",
  む: "mu",
  め: "me",
  も: "mo",
  や: "ya",
  ゆ: "yu",
  よ: "yo",
  ら: "ra",
  り: "ri",
  る: "ru",
  れ: "re",
  ろ: "ro",
  わ: "wa",
  を: "o",
  ぁ: "a",
  ぃ: "i",
  ぅ: "u",
  ぇ: "e",
  ぉ: "o",
  ゃ: "ya",
  ゅ: "yu",
  ょ: "yo",
};

function shiftToKatakana(kana: string): string {
  let shifted = "";
  for (const char of kana) {
    const code = char.codePointAt(0);
    if (code === undefined) continue;
    shifted += String.fromCodePoint(code + 0x60);
  }
  return shifted;
}

function withKatakana(hiragana: Record<string, string>): Map<string, string> {
  const table = new Map<string, string>();
  for (const [kana, romaji] of Object.entries(hiragana)) {
    table.set(kana, romaji);
    table.set(shiftToKatakana(kana), romaji);
  }
  return table;
}

const digraphs = withKatakana(hiraganaDigraphs);
const monographs = withKatakana(hiraganaMonographs);

const SOKUON = new Set(["っ", "ッ"]);
const LONG_VOWEL = "ー";
const MORAIC_N = new Set(["ん", "ン"]);
const VOWELS = "aiueo";
const N_APOSTROPHE_STARTS = "aiueoy";

type Mora = { romaji: string; length: number };

function lookupMora(reading: string, index: number): Mora | null {
  const pair = reading.slice(index, index + 2);
  const digraph = digraphs.get(pair);
  if (digraph !== undefined) return { romaji: digraph, length: 2 };
  const single = reading.slice(index, index + 1);
  const monograph = monographs.get(single);
  if (monograph !== undefined) return { romaji: monograph, length: 1 };
  return null;
}

function trailingVowel(piece: string, previous: string): string {
  const last = piece.slice(-1);
  return VOWELS.includes(last) ? last : previous;
}

function sokuonRomaji(reading: string, index: number): string {
  const next = lookupMora(reading, index + 1);
  if (next && next.romaji.length > 0) {
    return next.romaji.startsWith("ch") ? "t" : next.romaji.slice(0, 1);
  }
  return index + 1 < reading.length ? reading.charAt(index) : "";
}

function moraicNRomaji(reading: string, index: number): string {
  const next = lookupMora(reading, index + 1);
  return next && N_APOSTROPHE_STARTS.includes(next.romaji.slice(0, 1)) ? "n'" : "n";
}

function specialRomaji(reading: string, index: number, char: string, lastVowel: string): string {
  if (SOKUON.has(char)) return sokuonRomaji(reading, index);
  if (char === LONG_VOWEL) return lastVowel === "" ? char : lastVowel;
  if (MORAIC_N.has(char)) return moraicNRomaji(reading, index);
  return char;
}

export function toRomaji(reading: string): string {
  let out = "";
  let lastVowel = "";
  let index = 0;
  while (index < reading.length) {
    const mora = lookupMora(reading, index);
    if (mora) {
      out += mora.romaji;
      lastVowel = trailingVowel(mora.romaji, lastVowel);
      index += mora.length;
      continue;
    }
    const char = reading.charAt(index);
    const piece = specialRomaji(reading, index, char, lastVowel);
    out += piece;
    lastVowel = trailingVowel(piece, lastVowel);
    index += 1;
  }
  return out;
}
