import { resolveAppOrigin } from "../../../../lib/auth/origin";
import { getCurrentUser } from "../../../../lib/auth/session";
import { withUser } from "../../../../lib/db";
import { isValidUuid, parsePlacementBand } from "../../../../features/placement/config";
import { loadPublishedPlacementClips } from "../../../../features/placement/data";
import {
  gradePlacementClip,
  shouldStopEarly,
  type PlacementListeningEntry,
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

  const band = parsePlacementBand(body.band);
  if (!band) {
    return Response.json(
      { error: "Mức độ khó không hợp lệ." },
      { status: 400, headers: HEADERS },
    );
  }

  if (typeof body.dictation !== "string" || body.dictation.length > 1000) {
    return Response.json(
      { error: "Nội dung chép chính tả không hợp lệ." },
      { status: 400, headers: HEADERS },
    );
  }

  if (
    typeof body.selectedIndex !== "number" ||
    !Number.isInteger(body.selectedIndex) ||
    body.selectedIndex < 0
  ) {
    return Response.json(
      { error: "Lựa chọn trả lời không hợp lệ." },
      { status: 400, headers: HEADERS },
    );
  }

  const clips = await loadPublishedPlacementClips(user);

  const outcome = await withUser(user, async (db) => {
    const attempt = await db.one<{
      id: string;
      listening_results: unknown;
      stopped_early: boolean;
      completed_at: string | null;
    }>(
      `select id, listening_results, stopped_early, completed_at
       from public.placement_attempt
       where id = $1 and user_id = $2
       for update`,
      [body.attemptId, user.id],
    );

    if (!attempt) {
      return { kind: "not_found" as const };
    }
    if (attempt.completed_at !== null) {
      return { kind: "bad_request" as const, error: "Phiên xếp trình độ này đã hoàn tất." };
    }
    if (attempt.stopped_early) {
      return {
        kind: "bad_request" as const,
        error: "Bài kiểm tra nghe đã dừng sớm vì đủ dữ liệu đánh giá.",
      };
    }

    const existing = parseListeningResults(attempt.listening_results);
    const expectedClip = clips[existing.length];
    if (!expectedClip || expectedClip.band !== band) {
      return {
        kind: "bad_request" as const,
        error: "Đoạn gửi lên không đúng thứ tự hiện tại.",
      };
    }
    if ((body.selectedIndex as number) >= expectedClip.options.length) {
      return {
        kind: "bad_request" as const,
        error: "Lựa chọn trả lời nằm ngoài phạm vi.",
      };
    }

    const graded = gradePlacementClip(
      expectedClip.segment,
      expectedClip.answerIndex,
      body.dictation as string,
      body.selectedIndex as number,
    );

    const entry: PlacementListeningEntry = {
      band,
      score: graded.score,
      dictationScore: graded.dictationScore,
      questionCorrect: graded.questionCorrect,
      passed: graded.passed,
    };

    const nextResults = [...existing, entry];
    const stoppedEarly = shouldStopEarly(nextResults);
    const nextBand = stoppedEarly ? null : (clips[nextResults.length]?.band ?? null);

    await db.query(
      `update public.placement_attempt
       set listening_results = $1::jsonb,
           stopped_early = $2
       where id = $3 and user_id = $4`,
      [JSON.stringify(nextResults), stoppedEarly, attempt.id, user.id],
    );

    return {
      kind: "ok" as const,
      payload: {
        band,
        passed: graded.passed,
        score: graded.score,
        dictationScore: graded.dictationScore,
        questionCorrect: graded.questionCorrect,
        expectedText: expectedClip.segment.text,
        stoppedEarly,
        nextBand,
      },
    };
  });

  if (outcome.kind === "not_found") {
    return Response.json(
      { error: "Không tìm thấy phiên xếp trình độ." },
      { status: 404, headers: HEADERS },
    );
  }
  if (outcome.kind === "bad_request") {
    return Response.json({ error: outcome.error }, { status: 400, headers: HEADERS });
  }

  return Response.json(outcome.payload, { status: 200, headers: HEADERS });
}
