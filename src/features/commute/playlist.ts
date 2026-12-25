export type CommuteSegment = {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
  vi: string | null;
};

export type CommuteTrackCategory = "recent" | "week" | "low_shadow" | "suggested";

export type CommuteTrackKind = "lesson" | "clip";

export type CommuteTrack = {
  id: string;
  kind: CommuteTrackKind;
  category: CommuteTrackCategory;
  lessonId: string;
  lessonSlug: string;
  title: string;
  subtitle: string;
  audioUrl: string;
  durationMs: number;
  startMs: number;
  endMs: number;
  segments: CommuteSegment[];
  score?: number;
};

export type CommuteDailyGoal = {
  minutes: number;
  commuteMinutes: number;
  commuteSeconds: number;
  dailyGoalMinutes: number;
};

export type CommutePlaylistData = {
  tracks: CommuteTrack[];
  dailyGoal: CommuteDailyGoal;
};

export type CommuteLessonInput = {
  lessonId: string;
  lessonSlug: string;
  title: string;
  situation: string | null;
  topic: string;
  audioUrl: string;
  durationMs: number;
  segments: CommuteSegment[];
};

export type CommuteLowShadowInput = {
  lessonId: string;
  lessonSlug: string;
  lessonTitle: string;
  audioUrl: string;
  segment: CommuteSegment;
  score: number;
};

export type BuildCommutePlaylistInput = {
  recentLessons: readonly CommuteLessonInput[];
  weekLessons: readonly CommuteLessonInput[];
  lowShadowClips: readonly CommuteLowShadowInput[];
  fallbackLessons: readonly CommuteLessonInput[];
};

export const MAX_LOW_SHADOW_CLIPS = 8;

function toLessonTrack(
  lesson: CommuteLessonInput,
  category: "recent" | "week" | "suggested",
): CommuteTrack {
  const sortedSegments = [...lesson.segments].sort((a, b) => a.startMs - b.startMs);
  return {
    id: `lesson:${lesson.lessonSlug}`,
    kind: "lesson",
    category,
    lessonId: lesson.lessonId,
    lessonSlug: lesson.lessonSlug,
    title: lesson.title,
    subtitle: lesson.situation?.trim() || lesson.topic,
    audioUrl: lesson.audioUrl,
    durationMs: Math.max(0, lesson.durationMs),
    startMs: 0,
    endMs: Math.max(0, lesson.durationMs),
    segments: sortedSegments,
  };
}

export function buildCommutePlaylist(input: BuildCommutePlaylistInput): CommuteTrack[] {
  const tracks: CommuteTrack[] = [];
  const seenLessonSlugs = new Set<string>();
  let hasLearnedLesson = false;

  const pushLessons = (
    lessons: readonly CommuteLessonInput[],
    category: "recent" | "week" | "suggested",
  ) => {
    for (const lesson of lessons) {
      if (!lesson.audioUrl.trim()) continue;
      if (seenLessonSlugs.has(lesson.lessonSlug)) continue;
      seenLessonSlugs.add(lesson.lessonSlug);
      tracks.push(toLessonTrack(lesson, category));
      if (category === "recent" || category === "week") {
        hasLearnedLesson = true;
      }
    }
  };

  pushLessons(input.recentLessons, "recent");
  pushLessons(input.weekLessons, "week");

  const seenClips = new Set<string>();
  let clipCount = 0;
  for (const clip of input.lowShadowClips) {
    if (clipCount >= MAX_LOW_SHADOW_CLIPS) break;
    if (!clip.audioUrl.trim()) continue;
    if (clip.segment.endMs <= clip.segment.startMs) continue;
    const key = `${clip.lessonSlug}:${clip.segment.id}`;
    if (seenClips.has(key)) continue;
    seenClips.add(key);
    clipCount += 1;
    tracks.push({
      id: `clip:${key}`,
      kind: "clip",
      category: "low_shadow",
      lessonId: clip.lessonId,
      lessonSlug: clip.lessonSlug,
      title: clip.lessonTitle,
      subtitle: clip.segment.text,
      audioUrl: clip.audioUrl,
      durationMs: clip.segment.endMs - clip.segment.startMs,
      startMs: clip.segment.startMs,
      endMs: clip.segment.endMs,
      segments: [clip.segment],
      score: clip.score,
    });
  }

  if (!hasLearnedLesson) {
    pushLessons(input.fallbackLessons, "suggested");
  }

  return tracks;
}
