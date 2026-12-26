import { lstat } from "node:fs/promises";
import path from "node:path";
import { getCurrentUser } from "../../../../../../lib/auth/session";
import { resolveAppOrigin } from "../../../../../../lib/auth/origin";
import { validateConsentFile, writeConsent } from "../../../../../../features/admin/consent";
import { isValidSlug } from "../../../../../../features/admin/content-dir";
import { pipelineEnabled } from "../../../../../../features/admin/pipeline/flag";
import { contentRoot } from "../../../../../../features/admin/pipeline/run";

const HEADERS = { "Cache-Control": "no-store" };

function jsonReply(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: HEADERS });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) {
    return jsonReply({ ok: false, error: "Nguồn yêu cầu không hợp lệ." }, 403);
  }

  const user = await getCurrentUser();
  if (!user) return jsonReply({ ok: false, error: "Cần đăng nhập." }, 401);
  if (!user.isAdmin) return jsonReply({ ok: false, error: "Chỉ quản trị viên mới được cập nhật file đồng ý." }, 403);
  if (!pipelineEnabled()) {
    return jsonReply({ ok: false, error: "Pipeline local đang tắt (NOIDI_ADMIN_PIPELINE)." }, 403);
  }

  const { slug } = await context.params;
  if (!isValidSlug(slug)) {
    return jsonReply({ ok: false, error: "Slug bài không hợp lệ." }, 400);
  }

  const root = contentRoot();
  const folder = path.resolve(root, slug);
  const rel = path.relative(path.resolve(root), folder);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    return jsonReply({ ok: false, error: "Đường dẫn bài không hợp lệ." }, 400);
  }
  try {
    const info = await lstat(folder);
    if (!info.isDirectory()) return jsonReply({ ok: false, error: "Không tìm thấy bài học." }, 404);
  } catch {
    return jsonReply({ ok: false, error: "Không tìm thấy bài học." }, 404);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonReply({ ok: false, error: "Dữ liệu tải lên không hợp lệ." }, 400);
  }

  const speakerRaw = formData.get("speakerName");
  const speakerName = typeof speakerRaw === "string" ? speakerRaw.trim() : "";
  if (!speakerName || speakerName.length > 80) {
    return jsonReply({ ok: false, error: "Tên người nói phải dài 1–80 ký tự." }, 400);
  }

  const file = formData.get("consent");
  if (!(file instanceof File)) {
    return jsonReply({ ok: false, error: "Cần chọn file đồng ý của người nói." }, 400);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = validateConsentFile(file.name, bytes);
  if (!check.ok) {
    return jsonReply({ ok: false, error: check.error }, 400);
  }

  const consent = await writeConsent(folder, {
    ext: check.ext,
    mimeType: check.mimeType,
    bytes,
    speakerName,
  });

  return jsonReply({ ok: true, consent }, 200);
}
