import { resolveAppOrigin } from "../../../../lib/auth/origin";
import { getCurrentUser } from "../../../../lib/auth/session";
import { withUser } from "../../../../lib/db";
import {
  isValidTimezone,
  parseDailyMinutes,
  parseReminderTime,
} from "../../../../features/habits/config";
import {
  parseLearningGoal,
  SPEAKING_PROMPTS,
} from "../../../../features/placement/config";
import {
  loadPublishedPlacementClips,
  toPublicPlacementClip,
} from "../../../../features/placement/data";

const HEADERS = { "Cache-Control": "no-store" };
const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";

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

  const goal = parseLearningGoal(body.goal);
  if (!goal) {
    return Response.json(
      { error: "Mục tiêu học không hợp lệ." },
      { status: 400, headers: HEADERS },
    );
  }

  const dailyMinutes = parseDailyMinutes(body.dailyMinutes);
  if (dailyMinutes === null) {
    return Response.json(
      { error: "Thời lượng học mỗi ngày không hợp lệ." },
      { status: 400, headers: HEADERS },
    );
  }

  if (body.reminderEnabled !== undefined && typeof body.reminderEnabled !== "boolean") {
    return Response.json(
      { error: "Cài đặt nhắc học không hợp lệ." },
      { status: 400, headers: HEADERS },
    );
  }
  const reminderEnabled = body.reminderEnabled === true;

  let reminderTime: string | null = null;
  if (body.reminderTime !== undefined && body.reminderTime !== null && body.reminderTime !== "") {
    const parsedTime = parseReminderTime(body.reminderTime);
    if (!parsedTime) {
      return Response.json(
        { error: "Giờ nhắc học không hợp lệ." },
        { status: 400, headers: HEADERS },
      );
    }
    reminderTime = parsedTime;
  }
  if (reminderEnabled && !reminderTime) {
    return Response.json(
      { error: "Vui lòng chọn giờ nhắc học khi bật nhắc mỗi ngày." },
      { status: 400, headers: HEADERS },
    );
  }

  let timezone = DEFAULT_TIMEZONE;
  if (body.timezone !== undefined && body.timezone !== null && body.timezone !== "") {
    if (!isValidTimezone(body.timezone)) {
      return Response.json(
        { error: "Múi giờ không hợp lệ." },
        { status: 400, headers: HEADERS },
      );
    }
    timezone = body.timezone;
  }

  const [clips, attempt] = await Promise.all([
    loadPublishedPlacementClips(user),
    withUser(user, (db) =>
      db.one<{ id: string }>(
        `insert into public.placement_attempt
           (user_id, goal, daily_minutes, reminder_time, reminder_enabled, timezone)
         values ($1, $2, $3, $4, $5, $6)
         returning id`,
        [user.id, goal, dailyMinutes, reminderTime, reminderEnabled, timezone],
      ),
    ),
  ]);

  if (!attempt) {
    return Response.json(
      { error: "Không thể khởi tạo bài xếp trình độ." },
      { status: 500, headers: HEADERS },
    );
  }

  return Response.json(
    {
      attemptId: attempt.id,
      items: clips.map(toPublicPlacementClip),
      speakingPrompts: SPEAKING_PROMPTS,
    },
    { status: 200, headers: HEADERS },
  );
}
