import { resolveAppOrigin } from "../../../../lib/auth/origin";
import { getCurrentUser } from "../../../../lib/auth/session";
import { withUser } from "../../../../lib/db";
import {
  DEFAULT_LEVEL,
  isValidUuid,
  parseCefrLevel,
  parseLearningGoal,
  type CefrLevel,
  type PlacementBand,
} from "../../../../features/placement/config";
import {
  loadPublishedPlacementClips,
  recommendFirstLesson,
} from "../../../../features/placement/data";
import {
  computeListenLevel,
  computeSpeakLevel,
  type PlacementListeningEntry,
  type PlacementSpeakingEntry,
} from "../../../../features/placement/scoring";

const HEADERS = { "Cache-Control": "no-store" };

function parseListeningResults(raw: unknown): PlacementListeningEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is PlacementListeningEntry =>
      !!item &&
      typeof item === "object" &&
      typeof (item as PlacementListeningEntry).band === "string" &&
      typeof (item as PlacementListeningEntry).passed === "boolean",
  );
}

function parseSpeakingResults(raw: unknown): PlacementSpeakingEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is PlacementSpeakingEntry =>
      !!item &&
      typeof item === "object" &&
      typeof (item as PlacementSpeakingEntry).score === "number",
  );
}

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) {
    return new Response(null, { status: 403, headers: HEADERS });
  }

  const user = await getCurrentUser();
  if (!user) {
    return new Response(null, { status: 401, headers: HEADERS });
  }

  let body: Record<string, unknown>;
  try {
    const raw = await request.json();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return Response.json(
        { error: "Dữ liệu gửi lên không hợp lệ." },
        { status: 400, headers: HEADERS },
      );
    }
    body = raw as Record<string, unknown>;
  } catch {
    return Response.json(
      { error: "Dữ liệu gửi lên không phải JSON hợp lệ." },
      { status: 400, headers: HEADERS },
    );
  }

  if (!isValidUuid(body.attemptId)) {
    return Response.json(
      { error: "Mã phiên làm bài không hợp lệ." },
      { status: 400, headers: HEADERS },
    );
  }

  if (typeof body.skipSpeaking !== "boolean") {
    return Response.json(
      { error: "Thiếu trạng thái bỏ qua bước nói." },
      { status: 400, headers: HEADERS },
    );
  }

  let manualLevel: CefrLevel | null = null;
  if (body.manualLevel !== undefined && body.manualLevel !== null) {
    const parsed = parseCefrLevel(body.manualLevel);
    if (!parsed) {
      return Response.json(
        { error: "Trình độ chọn tay không hợp lệ." },
        { status: 400, headers: HEADERS },
      );
    }
    manualLevel = parsed;
  }

  const clips = await loadPublishedPlacementClips(user);

  const attempt = await withUser(user, (db) =>
    db.one<{
      id: string;
      goal: string | null;
      daily_minutes: number | null;
      reminder_time: string | null;
      reminder_enabled: boolean;
      timezone: string;
      listening_results: unknown;
      speaking_results: unknown;
      stopped_early: boolean;
      completed_at: string | null;
    }>(
      `select id, goal, daily_minutes, reminder_time, reminder_enabled, timezone,
              listening_results, speaking_results, stopped_early, completed_at
       from public.placement_attempt
       where id = $1 and user_id = $2`,
      [body.attemptId, user.id],
    ),
  );

  if (!attempt) {
    return Response.json(
      { error: "Không tìm thấy phiên xếp trình độ." },
      { status: 404, headers: HEADERS },
    );
  }

  if (attempt.completed_at) {
    return Response.json(
      { error: "Phiên xếp trình độ đã hoàn tất." },
      { status: 400, headers: HEADERS },
    );
  }

  const listeningResults = parseListeningResults(attempt.listening_results);
  const speakingResults = parseSpeakingResults(attempt.speaking_results);

  let highestBand: PlacementBand | null = null;
  let listenLevel: CefrLevel;

  if (clips.length === 0) {
    listenLevel = manualLevel ?? DEFAULT_LEVEL;
  } else {
    const computed = computeListenLevel(listeningResults);
    highestBand = computed.highestBand;
    listenLevel = computed.listenLevel;
  }

  const skippedSpeaking = body.skipSpeaking || speakingResults.length === 0;
  const speakLevel = skippedSpeaking
    ? listenLevel
    : computeSpeakLevel(
        speakingResults.map((item) => item.score),
        listenLevel,
      );

  const goal = parseLearningGoal(attempt.goal);
  const recommendedLesson = await recommendFirstLesson(user, listenLevel, goal);

  await withUser(user, async (db) => {
    await db.query(
      `update public.placement_attempt
       set highest_band = $1,
           listen_level = $2,
           speak_level = $3,
           skipped_speaking = $4,
           recommended_lesson_slug = $5,
           completed_at = now()
       where id = $6 and user_id = $7 and completed_at is null`,
      [
        highestBand,
        listenLevel,
        speakLevel,
        skippedSpeaking,
        recommendedLesson?.slug ?? null,
        attempt.id,
        user.id,
      ],
    );

    await db.query(
      `insert into public.profile
         (user_id, listen_level, speak_level, goal, daily_minutes, reminder_time,
          reminder_enabled, timezone, onboarding_completed_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, now())
       on conflict (user_id) do update set
         listen_level = excluded.listen_level,
         speak_level = excluded.speak_level,
         goal = excluded.goal,
         daily_minutes = excluded.daily_minutes,
         reminder_time = excluded.reminder_time,
         reminder_enabled = excluded.reminder_enabled,
         timezone = excluded.timezone,
         onboarding_completed_at = excluded.onboarding_completed_at`,
      [
        user.id,
        listenLevel,
        speakLevel,
        goal,
        attempt.daily_minutes,
        attempt.reminder_time,
        attempt.reminder_enabled,
        attempt.timezone,
      ],
    );
  });

  return Response.json(
    {
      listenLevel,
      speakLevel,
      highestBand,
      stoppedEarly: attempt.stopped_early,
      skippedSpeaking,
      recommendedLesson,
    },
    { status: 200, headers: HEADERS },
  );
}
