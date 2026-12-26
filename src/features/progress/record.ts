import type { Db } from "../../lib/db";
import { normalizePhonemeToIpa } from "../../lib/scoring/phonemes";
import { DEFAULT_TIMEZONE, getLocalDateString } from "../../lib/scoring/quota";
import type { WordScore } from "../../lib/scoring/types";

export type AggregatedPhoneme = {
  phoneme: string;
  count: number;
  avgScore: number;
};

export function aggregateWordPhonemes(words: readonly WordScore[]): AggregatedPhoneme[] {
  const buckets = new Map<string, { sum: number; count: number }>();

  for (const word of words) {
    if (!Array.isArray(word.phonemes)) continue;
    for (const item of word.phonemes) {
      if (typeof item.phoneme !== "string") continue;
      if (typeof item.score !== "number" || !Number.isFinite(item.score)) continue;
      const ipa = normalizePhonemeToIpa(item.phoneme);
      if (!ipa) continue;
      const clamped = Math.max(0, Math.min(100, item.score));
      const existing = buckets.get(ipa) ?? { sum: 0, count: 0 };
      existing.sum += clamped;
      existing.count += 1;
      buckets.set(ipa, existing);
    }
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([phoneme, data]) => ({
      phoneme,
      count: data.count,
      avgScore: Math.round((data.sum / data.count) * 100) / 100,
    }));
}

async function resolveUserTimezone(
  db: Db,
  userId: string,
  explicitTimezone?: string | null,
): Promise<string> {
  if (explicitTimezone?.trim()) {
    return explicitTimezone.trim();
  }
  const profile = await db.one<{ timezone: string | null }>(
    "select timezone from public.profile where user_id = $1",
    [userId],
  );
  return profile?.timezone?.trim() || DEFAULT_TIMEZONE;
}

export async function recordSpeechProgress(
  db: Db,
  params: {
    userId: string;
    timezone?: string | null;
    words: readonly WordScore[];
    sentencesCount?: number;
    audioSeconds?: number;
    now?: Date;
  },
): Promise<void> {
  const aggregated = aggregateWordPhonemes(params.words);
  if (aggregated.length > 0) {
    await db.query(
      `insert into public.phoneme_stat (user_id, phoneme, attempts, avg_score)
       select $1, p, c, s
       from unnest($2::text[], $3::int[], $4::numeric[]) as t(p, c, s)
       on conflict (user_id, phoneme) do update set
         attempts = public.phoneme_stat.attempts + excluded.attempts,
         avg_score = round(
           ((public.phoneme_stat.avg_score * public.phoneme_stat.attempts) + (excluded.avg_score * excluded.attempts))
           / (public.phoneme_stat.attempts + excluded.attempts),
           2
         ),
         updated_at = now()`,
      [
        params.userId,
        aggregated.map((item) => item.phoneme),
        aggregated.map((item) => item.count),
        aggregated.map((item) => item.avgScore),
      ],
    );
  }

  const timezone = await resolveUserTimezone(db, params.userId, params.timezone);
  const localDate = getLocalDateString(timezone, params.now ?? new Date());
  const sentencesToAdd = Math.max(1, Math.round(params.sentencesCount ?? 1));
  const safeSeconds =
    typeof params.audioSeconds === "number" && Number.isFinite(params.audioSeconds)
      ? Math.max(0, params.audioSeconds)
      : 0;

  if (safeSeconds >= 30) {
    const minutesToAdd = Math.max(1, Math.round(safeSeconds / 60));
    await db.query(
      `insert into public.daily_activity (user_id, date, minutes, sentences_shadowed, lessons_done)
       values ($1, $2, $3, $4, 0)
       on conflict (user_id, date) do update set
         minutes = public.daily_activity.minutes + excluded.minutes,
         sentences_shadowed = public.daily_activity.sentences_shadowed + excluded.sentences_shadowed`,
      [params.userId, localDate, minutesToAdd, sentencesToAdd],
    );
  } else {
    await db.query(
      `insert into public.daily_activity (user_id, date, minutes, sentences_shadowed, lessons_done)
       values ($1, $2, 1, $3, 0)
       on conflict (user_id, date) do update set
         minutes = greatest(1, public.daily_activity.minutes),
         sentences_shadowed = public.daily_activity.sentences_shadowed + excluded.sentences_shadowed`,
      [params.userId, localDate, sentencesToAdd],
    );
  }
}

export async function recordListeningCompletion(
  db: Db,
  params: {
    userId: string;
    lessonId: string;
    contentVersion: number;
    wasAlreadyCompleted: boolean;
    timezone?: string | null;
    now?: Date;
  },
): Promise<void> {
  if (params.wasAlreadyCompleted) {
    return;
  }

  await db.query(
    `insert into public.lesson_progress (user_id, lesson_id, step, content_version, completed_at)
     values ($1, $2, 'test', $3, now())
     on conflict (user_id, lesson_id) do update set
       completed_at = coalesce(public.lesson_progress.completed_at, now())`,
    [params.userId, params.lessonId, params.contentVersion],
  );

  const timezone = await resolveUserTimezone(db, params.userId, params.timezone);
  const localDate = getLocalDateString(timezone, params.now ?? new Date());

  await db.query(
    `insert into public.daily_activity (user_id, date, minutes, sentences_shadowed, lessons_done)
     values ($1, $2, 2, 0, 1)
     on conflict (user_id, date) do update set
       minutes = public.daily_activity.minutes + excluded.minutes,
       lessons_done = public.daily_activity.lessons_done + excluded.lessons_done`,
    [params.userId, localDate],
  );
}

export async function recordListenPassMinutes(
  db: Db,
  params: {
    userId: string;
    durationMs: number | null | undefined;
    timezone?: string | null;
    now?: Date;
  },
): Promise<void> {
  const timezone = await resolveUserTimezone(db, params.userId, params.timezone);
  const localDate = getLocalDateString(timezone, params.now ?? new Date());
  const safeDuration =
    typeof params.durationMs === "number" && Number.isFinite(params.durationMs)
      ? Math.max(0, params.durationMs)
      : 0;
  const minutesToAdd = Math.max(1, Math.round(safeDuration / 60_000));

  await db.query(
    `insert into public.daily_activity (user_id, date, minutes, sentences_shadowed, lessons_done)
     values ($1, $2, $3, 0, 0)
     on conflict (user_id, date) do update set
       minutes = public.daily_activity.minutes + excluded.minutes`,
    [params.userId, localDate, minutesToAdd],
  );
}
