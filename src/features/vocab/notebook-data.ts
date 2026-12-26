import "server-only";
import { withUser, type DbUser, type Tables } from "../../lib/db";
import { lessonMediaUrl } from "../../lib/storage/objects";
import {
  getActiveSpeechThresholds, isCefrLevel, resolveThresholdsForLevel,
  type LevelThreshold, type ThresholdLevelKey,
} from "../../lib/scoring/thresholds";
import { segmentsFromPayload } from "../player/controls";
import { vocabFromPayload } from "./cards";
import { normalizeTermKey } from "./lookup";
import type { VocabNotebookItem } from "./notebook-filter";

export type VocabNotebookData = {
  items: VocabNotebookItem[];
  lessons: Array<{ id: string; slug: string; title: string }>;
  dueCount: number;
  learnerLevel: ThresholdLevelKey;
  speechThreshold: LevelThreshold;
};
export type VocabNotebookResult = { kind: "ok"; data: VocabNotebookData } | { kind: "error" };

type Row = Omit<Tables<"vocab_item">, "ease"> & {
  ease: string;
  slug: string | null;
  title: string | null;
  duration_ms: number | null;
  audio: string | null;
  payload: unknown;
};

function toItem(row: Row): VocabNotebookItem {
  const key = normalizeTermKey(row.term);
  const cards = row.ipa && row.meaning_vi ? [] :
    vocabFromPayload(row.payload).filter(card => normalizeTermKey(card.term) === key);
  const card = cards.find(c => c.segmentId === row.segment_id) ?? cards[0];
  const segment = row.context_text && row.start_ms != null && row.end_ms != null ? null :
    segmentsFromPayload(row.payload)?.segments.find(s => s.id === (row.segment_id ?? card?.segmentId));
  let audioUrl = null;
  try {
    if (row.audio) audioUrl = lessonMediaUrl(row.audio);
  } catch {
    // A stale media path should not prevent text review.
  }
  const source = row.meaning_source;
  return {
    id: row.id, term: row.term, ipa: row.ipa ?? card?.ipa ?? null,
    meaningVi: row.meaning_vi ?? card?.vi ?? null,
    meaningSource: source === "approved" || source === "auto_ai" || source === "auto_dict" ? source : null,
    contextText: row.context_text ?? segment?.text ?? null,
    startMs: row.start_ms ?? segment?.startMs ?? null, endMs: row.end_ms ?? segment?.endMs ?? null,
    lessonId: row.lesson_id, lessonSlug: row.slug, lessonTitle: row.title,
    audioUrl, lessonDurationMs: row.duration_ms,
    ease: Number(row.ease), intervalDays: row.interval_days,
    dueAt: new Date(row.due_at).toISOString(), createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function getVocabNotebook(user: DbUser, now = new Date()): Promise<VocabNotebookResult> {
  try {
    const [[rows, profile], thresholds] = await Promise.all([
      withUser(user, db => Promise.all([
        db.query<Row>(`select v.*, l.slug, l.title, l.duration_ms,
          coalesce(lc.media->>'audio', l.media->>'audio') as audio,
          case when v.context_text is null or v.start_ms is null or v.end_ms is null
            or v.ipa is null or v.meaning_vi is null then lc.payload end as payload
          from public.vocab_item v
          left join public.lesson l on l.id = v.lesson_id and l.status = 'published'
          left join public.lesson_content lc on lc.lesson_id = l.id
            and lc.version = coalesce(v.content_version, l.published_version, l.version)
          where v.user_id = $1 order by v.due_at asc, v.created_at desc`, [user.id]),
        db.one<{ level: string | null }>("select speak_level as level from public.profile where user_id = $1", [user.id]),
      ])),
      getActiveSpeechThresholds(),
    ]);
    const { levelKey, threshold } = resolveThresholdsForLevel(thresholds, isCefrLevel(profile?.level) ? profile.level : null);
    const items = rows.map(toItem);
    const lessons = new Map<string, VocabNotebookData["lessons"][number]>();
    for (const { lessonId: id, lessonSlug: slug, lessonTitle: title } of items) {
      if (id && slug && title) lessons.set(id, { id, slug, title });
    }
    return { kind: "ok", data: {
      items, lessons: [...lessons.values()].sort((a, b) => a.title.localeCompare(b.title, "vi")),
      dueCount: items.filter(item => Date.parse(item.dueAt) <= now.getTime()).length,
      learnerLevel: levelKey, speechThreshold: threshold,
    } };
  } catch {
    return { kind: "error" };
  }
}

export async function getDueVocabCount(user: DbUser, now = new Date()): Promise<number> {
  const row = await withUser(user, db => db.one<{ count: number }>(
    "select count(*)::int as count from public.vocab_item where user_id = $1 and due_at <= $2",
    [user.id, now],
  ));
  return row?.count ?? 0;
}
