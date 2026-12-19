import { grammarUnits } from "./grammar.ts";
import { type ChapterSpec, groupIntoChapters } from "./group.ts";
import { hiraganaChapter } from "./hiragana.ts";
import { kanjiUnits } from "./kanji.ts";
import { katakanaChapter } from "./katakana.ts";
import type { SeedChapter } from "./types.ts";
import { vocabUnits } from "./vocab.ts";

const CHAPTER_SPECS: ChapterSpec[] = [
  {
    title: "Basic Kanji",
    kind: "kanji",

    unitTitles: [
      "Core & most useful",
      "Numbers, time & money",
      "Daily-life verbs & adjectives",
      "Places, directions & nature",
    ],
  },
  {
    title: "Everyday Life",
    kind: "vocab",
    unitTitles: [
      "Daily verbs",
      "Time expressions",
      "Food & restaurants",
      "Shopping & money",
      "Transport & directions",
    ],
  },
  {
    title: "People, Places & Work",
    kind: "vocab",
    unitTitles: [
      "People & relationships",
      "Health & body",
      "Home & living spaces",
      "Weather & seasons",
      "Work & school",
      "City life & entertainment",
    ],
  },
  {
    title: "Describing & Feeling",
    kind: "vocab",
    unitTitles: ["Adjectives", "Feelings & emotions", "Frequency & quantity adverbs"],
  },
  {
    title: "Toward N4",
    kind: "vocab",
    unitTitles: [
      "Verbs — motion, change & giving",
      "Verbs — communication & thought",
      "Nouns — abstract & everyday",
      "Particles",
      "Reading vocabulary",
    ],
  },
  {
    title: "Linking Actions",
    kind: "grammar",
    unitTitles: [
      "Sequence — after doing",
      "Purpose — in order to",
      "Simultaneous actions — while doing",
      "Listing actions — doing this & that",
    ],
  },
  {
    title: "Intention & Attempt",
    kind: "grammar",
    unitTitles: [
      "Trying — try doing & want to try",
      "Change of state — become able to / stop doing",
      "Completion — end up doing",
    ],
  },
  {
    title: "Thoughts, Guessing & Conditions",
    kind: "grammar",
    unitTitles: [
      "Reported thoughts — I think / they said",
      "Speculation — might be, probably, should be",
      "Hearsay & appearance — apparently, looks like",
      "Comparison — as much as, to the extent that",
      "Conditionals — if",
      "Contrast — even though",
    ],
  },
  {
    title: "Advanced Verb Forms",
    kind: "grammar",
    unitTitles: [
      "Favors — giving & receiving",
      "Causative — make/let someone do",
      "Passive — it was done to me",
      "Ability — potential form",
    ],
  },
];

export const curriculum: SeedChapter[] = [
  hiraganaChapter,
  katakanaChapter,
  ...groupIntoChapters([...kanjiUnits, ...vocabUnits, ...grammarUnits], CHAPTER_SPECS),
];
