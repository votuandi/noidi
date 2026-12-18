import { getCurrentUser } from "@/lib/auth/session";
import { resolveAppOrigin } from "../../../../lib/auth/origin";
import { readLimited } from "../../../../lib/http/read-limited";
import { getActiveSummaryLlmConfig } from "../../../../features/admin/ai-settings";
import {
  gradeSummaryWithLlm,
  parseAdminSummaryGradeBody,
} from "../../../../features/tests/summary";

const HEADERS = { "Cache-Control": "no-store" };
const MAX_BODY_BYTES = 32768;

function jsonReply(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: HEADERS });
}

function emptyReply(status: number): Response {
  return new Response(null, { status, headers: HEADERS });
}

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) {
    return emptyReply(403);
  }

  const user = await getCurrentUser();
  if (!user) return emptyReply(401);
  if (!user.isAdmin) return emptyReply(403);

  const rawBody = await readLimited(request, MAX_BODY_BYTES);
  if (rawBody === null) return emptyReply(413);

  const parsed = parseAdminSummaryGradeBody(rawBody);
  if (!parsed.ok) {
    if (parsed.code === "too_short") {
      return jsonReply(
        {
          code: "too_short",
          message:
            "Bài tóm tắt cần ít nhất 10 từ để AI có đủ nội dung chấm. Hãy viết thêm vài ý chính bạn nghe được nhé.",
          wordCount: parsed.wordCount,
        },
        400,
      );
    }
    if (parsed.code === "too_long") {
      return jsonReply(
        {
          code: "too_long",
          message:
            "Bài tóm tắt tối đa 400 từ (3.000 ký tự). Hãy rút gọn lại các ý chính nhé.",
          wordCount: parsed.wordCount,
        },
        400,
      );
    }
    return jsonReply(
      { code: "invalid", message: "Dữ liệu gửi lên không hợp lệ." },
      400,
    );
  }

  const body = parsed.value;
  const activeConfig = await getActiveSummaryLlmConfig();
  const graded = await gradeSummaryWithLlm({
    summary: body.summary,
    transcript: body.transcript,
    lang: body.lang,
    text: body.text,
    provider: activeConfig?.provider,
    model: activeConfig?.model,
  });

  if (!graded.ok) {
    const status = graded.code === "unavailable" ? 503 : 502;
    return jsonReply({ code: graded.code, message: graded.message }, status);
  }

  return jsonReply(
    {
      score: graded.score,
      rubric: graded.rubric,
      feedback: graded.feedback,
      sample: body.summary.sample,
      model: graded.model,
    },
    200,
  );
}
