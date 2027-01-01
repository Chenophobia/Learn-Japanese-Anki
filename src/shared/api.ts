import { z } from "zod/mini";
import { cardFacesSchema, unitKindSchema } from "./cards.ts";

const queueCountsSchema = z.object({ due: z.number(), newAvailable: z.number() });
export type QueueCounts = z.infer<typeof queueCountsSchema>;

const unitProgressSchema = z.object({
  id: z.number(),
  title: z.string(),
  kind: unitKindSchema,
  total: z.number(),
  introduced: z.number(),
  mature: z.number(),
  status: z.enum(["done", "current", "locked"]),
});
export type UnitProgress = z.infer<typeof unitProgressSchema>;

const chapterProgressSchema = z.object({
  id: z.number(),
  title: z.string(),
  kind: unitKindSchema,
  total: z.number(),
  introduced: z.number(),
  units: z.array(unitProgressSchema),
});
export type ChapterProgress = z.infer<typeof chapterProgressSchema>;

const accuracyDaySchema = z.object({
  date: z.string(),
  accuracy: z.number(),
  reviews: z.number(),
});
export type AccuracyDay = z.infer<typeof accuracyDaySchema>;

const statsSchema = z.object({
  learned: z.number(),
  mature: z.number(),
  young: z.number(),
  streak: z.number(),
  bestStreak: z.number(),
  retention: z.nullable(z.number()),
  dueToday: z.number(),
  dueTomorrow: z.number(),
  reviewsByDay: z.array(z.object({ date: z.string(), count: z.number() })),
  accuracyByDay: z.array(accuracyDaySchema),
});
export type Stats = z.infer<typeof statsSchema>;

const ratingPreviewSchema = z.object({
  rating: z.literal([1, 2, 3, 4]),
  label: z.string(),
  interval: z.string(),
});
export type RatingPreview = z.infer<typeof ratingPreviewSchema>;

const studyItemSchema = z.intersection(
  cardFacesSchema,
  z.object({
    cardId: z.number(),
    unitTitle: z.string(),
    isNew: z.boolean(),
    previews: z.array(ratingPreviewSchema),
  }),
);
export type StudyItem = z.infer<typeof studyItemSchema>;

export const studyDataSchema = z.object({
  counts: queueCountsSchema,
  item: z.nullable(studyItemSchema),
  curriculumFinished: z.boolean(),
  laterToday: z.nullable(z.string()),
});
export type StudyData = z.infer<typeof studyDataSchema>;

const practiceTopicSchema = z.object({
  id: z.number(),
  title: z.string(),
  kind: unitKindSchema,
  learned: z.number(),
});
const practiceChapterSchema = z.object({
  id: z.number(),
  title: z.string(),
  topics: z.array(practiceTopicSchema),
});
export type PracticeChapter = z.infer<typeof practiceChapterSchema>;

const practiceCardSchema = z.intersection(
  cardFacesSchema,
  z.object({
    cardId: z.number(),
    topicId: z.number(),
    missCount: z.number(),
    lastMissedAt: z.nullable(z.string()),
  }),
);
export const practiceDataSchema = z.object({
  chapters: z.array(practiceChapterSchema),
  cards: z.array(practiceCardSchema),
});
export type PracticeData = z.infer<typeof practiceDataSchema>;

export const mapDataSchema = z.object({
  chapters: z.array(chapterProgressSchema),
  counts: queueCountsSchema,
});
export type MapData = z.infer<typeof mapDataSchema>;

export const statsDataSchema = z.object({
  stats: statsSchema,
  chapters: z.array(chapterProgressSchema),
});
export type StatsData = z.infer<typeof statsDataSchema>;

export const redirectSchema = z.object({ redirectTo: z.string() });

export const errorSchema = z.object({ error: z.string() });

export const loginResponseSchema = z.union([
  redirectSchema,
  z.extend(errorSchema, { username: z.optional(z.string()) }),
]);

export const METRIC_PAGES = ["map", "study", "practice", "talk", "stats", "other"] as const;
export const BROWSER_NUMBERS_PATH = "/api/numbers";

export const browserMessageSchema = z.union([
  z.strictObject({
    kind: z.literal("page"),
    page: z.enum(METRIC_PAGES),
    seconds: z.number().check(z.minimum(0), z.maximum(600)),
  }),
  z.strictObject({ kind: z.literal("fault"), page: z.enum(METRIC_PAGES) }),
]);

export type BrowserMessage = z.infer<typeof browserMessageSchema>;
