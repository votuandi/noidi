import { getCurrentUser } from "@/lib/auth/session";
import { resolveAppOrigin } from "../../../../../lib/auth/origin";
import { readLimited } from "../../../../../lib/http/read-limited";
import {
  ErrorRuleTtsError,
  synthesizeErrorRuleAudio,
} from "../../../../../lib/tts/error-rule-tts";

const HEADERS = { "Cache-Control": "no-store" };
const MAX_BODY_BYTES = 4096;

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

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return jsonReply({ code: "invalid", message: "JSON gửi lên không hợp lệ." }, 400);
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return jsonReply({ code: "invalid", message: "Dữ liệu gửi lên không hợp lệ." }, 400);
  }

  const { slug, slot, text } = parsed as Record<string, unknown>;
  if (typeof slug !== "string" || typeof slot !== "string" || typeof text !== "string") {
    return jsonReply(
      { code: "invalid", message: "Cần truyền đủ slug, slot và text dạng chuỗi." },
      400,
    );
  }

  try {
    const result = await synthesizeErrorRuleAudio({ slug, slot, text });
    return jsonReply(result, 200);
  } catch (error) {
    if (error instanceof ErrorRuleTtsError) {
      return jsonReply({ code: error.code, message: error.message }, error.status);
    }
    return jsonReply(
      { code: "provider_error", message: "Không thể tạo audio lúc này." },
      502,
    );
  }
}
