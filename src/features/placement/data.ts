import "server-only";
import { withUser, type DbUser } from "../../lib/db";
import { lessonMediaUrl } from "../../lib/storage/objects";
import { segmentsFromPayload } from "../player/controls";
import type { DictationSegment } from "../tests/dictation";
import {
  PLACEMENT_BANDS,
  parsePlacementBand,
  type CefrLevel,
  type LearningGoal,
  type PlacementBand,
} from "./config";
import {
  pickRecommendedLesson,
  type RecommendedLesson,
  type RecommendedLessonCandidate,
} from "./scoring";

export type AdminPlacementItem = {
  id: string;
  band: PlacementBand;
  lessonId: string;
  lessonSlug: string;
  lessonTitle: string;
  lessonStatus: string;
  lessonVersion: number;
  segmentId: string;
  segmentText: string | null;
  question: string;
  options: string[];
  answerIndex: number;
  updatedAt: string;
};

export type PlacementClipServer = {
  id: string;
  band: PlacementBand;
  lessonId: string;
  lessonSlug: string;
  audioUrl: string;
  segmentId: string;
  startMs: number;
  endMs: number;
  question: string;
  options: string[];
  answerIndex: number;
  segment: DictationSegment;
};

export type PlacementPublicClip = {
  band: PlacementBand;
  audioUrl: string;
  segmentId: string;
  startMs: number;
  endMs: number;
  question: string;
  options: string[];
};

type AdminPlacementRow = {
  id: string;
  band: string;
  lesson_id: string;
  lesson_slug: string;
  lesson_title: string;
  lesson_status: string;
  lesson_version: number;
  segment_id: string;
  question: string;
  options: unknown;
  answer_index: number;
  updated_at: string;
  payload: unknown;
};

type PublishedPlacementRow = {
  id: string;
  band: string;
  lesson_id: string;
  lesson_slug: string;
  lesson_status: string;
  segment_id: string;
  question: string;
  options: unknown;
  answer_index: number;
  media: unknown;
  payload: unknown;
};

function parseOptions(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const list = raw
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  if (list.length < 2 || list.length > 4) return null;
  return list;
}

function extractAudioPath(media: unknown): string | null {
  if (!media || typeof media !== "object" || Array.isArray(media)) return null;
  if (!("audio" in media) || typeof media.audio !== "string" || !media.audio.trim()) return null;
  return media.audio;
}

function bandOrder(band: PlacementBand): number {
  return PLACEMENT_BANDS.indexOf(band);
}

export function toPublicPlacementClip(clip: PlacementClipServer): PlacementPublicClip {
  return {
    band: clip.band,
    audioUrl: clip.audioUrl,
    segmentId: clip.segmentId,
    startMs: clip.startMs,
    endMs: clip.endMs,
    question: clip.question,
    options: [...clip.options],
  };
}

function mapAdminPlacementRow(row: AdminPlacementRow): AdminPlacementItem | null {
  const band = parsePlacementBand(row.band);
  const options = parseOptions(row.options);
  if (!band || !options) return null;

  const parsed = segmentsFromPayload(row.payload);
  const seg = parsed?.segments.find((s) => s.id === row.segment_id) ?? null;

  return {
    id: row.id,
    band,
    lessonId: row.lesson_id,
    lessonSlug: row.lesson_slug,
    lessonTitle: row.lesson_title,
    lessonStatus: row.lesson_status,
    lessonVersion: row.lesson_version,
    segmentId: row.segment_id,
    segmentText: seg?.text ?? null,
    question: row.question,
    options,
    answerIndex: row.answer_index,
    updatedAt: row.updated_at,
  };
}

export async function listAdminPlacementItems(admin: DbUser): Promise<AdminPlacementItem[]> {
  const rows = await withUser(admin, (db) =>
    db.query<AdminPlacementRow>(
      `select
         pi.id,
         pi.band,
         pi.lesson_id,
         l.slug as lesson_slug,
         l.title as lesson_title,
         l.status as lesson_status,
         l.version as lesson_version,
         pi.segment_id,
         pi.question,
         pi.options,
         pi.answer_index,
         pi.updated_at,
         lc.payload
       from public.placement_item pi
       join public.lesson l on l.id = pi.lesson_id
       left join public.lesson_content lc
         on lc.lesson_id = l.id and lc.version = l.version`,
    ),
  );

  return rows
    .map(mapAdminPlacementRow)
    .filter((item): item is AdminPlacementItem => item !== null)
    .sort((a, b) => bandOrder(a.band) - bandOrder(b.band));
}

export async function listPlacementItemsForLesson(
  admin: DbUser,
  lessonId: string,
): Promise<AdminPlacementItem[]> {
  const rows = await withUser(admin, (db) =>
    db.query<AdminPlacementRow>(
      `select
         pi.id,
         pi.band,
         pi.lesson_id,
         l.slug as lesson_slug,
         l.title as lesson_title,
         l.status as lesson_status,
         l.version as lesson_version,
         pi.segment_id,
         pi.question,
         pi.options,
         pi.answer_index,
         pi.updated_at,
         lc.payload
       from public.placement_item pi
       join public.lesson l on l.id = pi.lesson_id
       left join public.lesson_content lc
         on lc.lesson_id = l.id and lc.version = l.version
       where pi.lesson_id = $1`,
      [lessonId],
    ),
  );

  return rows
    .map(mapAdminPlacementRow)
    .filter((item): item is AdminPlacementItem => item !== null)
    .sort((a, b) => bandOrder(a.band) - bandOrder(b.band));
}

export async function loadPublishedPlacementClips(user: DbUser): Promise<PlacementClipServer[]> {
  const rows = await withUser(user, (db) =>
    db.query<PublishedPlacementRow>(
      `select
         pi.id,
         pi.band,
         pi.lesson_id,
         l.slug as lesson_slug,
         l.status as lesson_status,
         pi.segment_id,
         pi.question,
         pi.options,
         pi.answer_index,
         coalesce(lc.media, l.media) as media,
         lc.payload
       from public.placement_item pi
       join public.lesson l on l.id = pi.lesson_id
       join public.lesson_content lc
         on lc.lesson_id = l.id
        and lc.version = coalesce(l.published_version, l.version)
       where l.status = 'published'`,
    ),
  );

  const clips: PlacementClipServer[] = [];
  for (const row of rows) {
    if (row.lesson_status !== "published") continue;
    const band = parsePlacementBand(row.band);
    const options = parseOptions(row.options);
    const audioPath = extractAudioPath(row.media);
    if (!band || !options || !audioPath) continue;
    if (row.answer_index < 0 || row.answer_index >= options.length) continue;

    const parsed = segmentsFromPayload(row.payload);
    const seg = parsed?.segments.find((s) => s.id === row.segment_id);
    if (!seg) continue;

    clips.push({
      id: row.id,
      band,
      lessonId: row.lesson_id,
      lessonSlug: row.lesson_slug,
      audioUrl: lessonMediaUrl(audioPath),
      segmentId: seg.id,
      startMs: seg.startMs,
      endMs: seg.endMs,
      question: row.question,
      options,
      answerIndex: row.answer_index,
      segment: {
        id: seg.id,
        speaker: seg.speaker,
        text: seg.text,
        startMs: seg.startMs,
        endMs: seg.endMs,
        words: seg.words.map((w) => ({
          t: w.t,
          s: w.s,
          e: w.e,
          weak: w.weak,
        })),
      },
    });
  }

  return clips.sort((a, b) => bandOrder(a.band) - bandOrder(b.band));
}

export async function recommendFirstLesson(
  user: DbUser,
  listenLevel: CefrLevel,
  goal: LearningGoal | null,
): Promise<RecommendedLesson | null> {
  const rows = await withUser(user, (db) =>
    db.query<{
      slug: string;
      title: string;
      topic: string;
      cefr: string;
      duration_ms: number;
      status: string;
    }>(
      `select slug, title, topic, cefr, duration_ms, status
       from public.lesson
       where status = 'published'
       order by created_at asc`,
    ),
  );

  const candidates: RecommendedLessonCandidate[] = rows.map((row) => ({
    slug: row.slug,
    title: row.title,
    topic: row.topic,
    cefr: row.cefr,
    durationMs: row.duration_ms,
    status: row.status,
  }));

  return pickRecommendedLesson(candidates, listenLevel, goal);
}
