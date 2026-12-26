import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getCurrentUser } from "../../../../../lib/auth/session";
import { resolveAppOrigin } from "../../../../../lib/auth/origin";
import { validateConsentFile, validateVideoFile, validateWavFile, writeConsent } from "../../../../../features/admin/consent";
import { isValidSlug } from "../../../../../features/admin/content-dir";
import { pipelineEnabled } from "../../../../../features/admin/pipeline/flag";
import { contentRoot, isCreatableSlug, runPipeline } from "../../../../../features/admin/pipeline/run";
import { readRunState, startImportRun } from "../../../../../features/admin/pipeline/runs";
import { scriptState } from "../../../../../features/admin/script-state";

const HEADERS = { "Cache-Control": "no-store" };

function jsonReply(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: HEADERS });
}

function getString(formData: FormData, key: string): string {
  const val = formData.get(key);
  return typeof val === "string" ? val.trim() : "";
}

function getFile(formData: FormData, key: string): File | null {
  const val = formData.get(key);
  return val instanceof File ? val : null;
}

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) {
    return jsonReply({ ok: false, error: "Nguồn yêu cầu không hợp lệ." }, 403);
  }

  const user = await getCurrentUser();
  if (!user) return jsonReply({ ok: false, error: "Cần đăng nhập." }, 401);
  if (!user.isAdmin) return jsonReply({ ok: false, error: "Chỉ quản trị viên mới được nhập bài." }, 403);
  if (!pipelineEnabled()) {
    return jsonReply({ ok: false, error: "Pipeline local đang tắt (NOIDI_ADMIN_PIPELINE)." }, 403);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonReply({ ok: false, error: "Dữ liệu tải lên không phải multipart/form-data hợp lệ." }, 400);
  }

  const mode = getString(formData, "mode");
  if (mode !== "script" && mode !== "free") {
    return jsonReply({ ok: false, error: "Chế độ nhập phải là 'script' hoặc 'free'." }, 400);
  }

  const provider = (getString(formData, "provider") || "whisperx").toLowerCase();
  if (provider !== "whisperx" && provider !== "fake") {
    return jsonReply({ ok: false, error: "Bộ căn thời gian không hợp lệ." }, 400);
  }
  if (provider === "fake" && process.env.NOIDI_ASR_FAKE !== "1") {
    return jsonReply({ ok: false, error: "Bộ căn thời gian giả (fake) chưa được bật (NOIDI_ASR_FAKE=1)." }, 403);
  }

  const speakerName = getString(formData, "speakerName");
  if (!speakerName || speakerName.length > 80) {
    return jsonReply({ ok: false, error: "Tên người nói phải dài 1–80 ký tự." }, 400);
  }

  const audioFile = getFile(formData, "audio");
  const videoFile = getFile(formData, "video");
  if (!audioFile && !videoFile) {
    return jsonReply({ ok: false, error: "Cần chọn ít nhất file audio WAV hoặc file video." }, 400);
  }
  const consentFile = getFile(formData, "consent");
  if (!consentFile) {
    return jsonReply({ ok: false, error: "Cần đính kèm file đồng ý của người nói." }, 400);
  }

  const [audioBuf, videoBuf, consentBuf] = await Promise.all([
    audioFile ? audioFile.arrayBuffer() : Promise.resolve(null),
    videoFile ? videoFile.arrayBuffer() : Promise.resolve(null),
    consentFile.arrayBuffer(),
  ]);
  const audioBytes = audioBuf ? new Uint8Array(audioBuf) : null;
  const videoBytes = videoBuf ? new Uint8Array(videoBuf) : null;
  const consentBytes = new Uint8Array(consentBuf);

  if (audioBytes) {
    const wavCheck = validateWavFile(audioBytes);
    if (!wavCheck.ok) {
      return jsonReply({ ok: false, error: wavCheck.error }, 400);
    }
  }
  let videoExt: string | null = null;
  if (videoFile && videoBytes) {
    const videoCheck = validateVideoFile(videoFile.name, videoBytes);
    if (!videoCheck.ok) {
      return jsonReply({ ok: false, error: videoCheck.error }, 400);
    }
    videoExt = videoCheck.ext;
  }
  const consentCheck = validateConsentFile(consentFile.name, consentBytes);
  if (!consentCheck.ok) {
    return jsonReply({ ok: false, error: consentCheck.error }, 400);
  }

  const root = contentRoot();
  let targetSlug = "";
  let cefr = "B1";

  if (mode === "script") {
    const existingSlug = getString(formData, "existingSlug") || getString(formData, "slug");
    if (!isValidSlug(existingSlug)) {
      return jsonReply({ ok: false, error: "Slug bài có sẵn không hợp lệ." }, 400);
    }
    const folder = path.resolve(root, existingSlug);
    const rel = path.relative(path.resolve(root), folder);
    if (rel.startsWith("..") || path.isAbsolute(rel)) {
      return jsonReply({ ok: false, error: "Đường dẫn bài không hợp lệ." }, 400);
    }
    try {
      const scriptRaw = JSON.parse(await readFile(path.join(folder, "script.json"), "utf8"));
      if (!scriptRaw || typeof scriptRaw !== "object" || Array.isArray(scriptRaw) || scriptState(scriptRaw) !== "approved") {
        return jsonReply({ ok: false, error: "Bài đã chọn chưa có kịch bản được duyệt." }, 400);
      }
      if (typeof scriptRaw.cefr === "string") cefr = scriptRaw.cefr;
    } catch {
      return jsonReply({ ok: false, error: "Không tìm thấy kịch bản đã duyệt của bài này." }, 400);
    }
    targetSlug = existingSlug;
  } else {
    const slug = getString(formData, "slug");
    if (!isCreatableSlug(slug)) {
      return jsonReply({ ok: false, error: "Slug chỉ gồm chữ thường, số và dấu gạch nối, tối đa 80 ký tự." }, 400);
    }
    const title = getString(formData, "title");
    const topic = getString(formData, "topic");
    const situation = getString(formData, "situation");
    cefr = getString(formData, "cefr") || "B1";
    const accent = getString(formData, "accent") || "en-US";
    const focus = formData
      .getAll("focus")
      .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
      .map((v) => v.trim());

    const briefResult = await runPipeline<{ slug: string }>(
      ["brief", slug, "--input", "-", "--root", root],
      {
        title,
        topic,
        situation,
        cefr,
        form: "monologue",
        speakers: [{ name: speakerName.slice(0, 40), accent, role: "Speaker" }],
        focus,
      },
    );
    if (!briefResult.ok) {
      return jsonReply(
        {
          ok: false,
          error: briefResult.error,
          fieldErrors: briefResult.fieldErrors,
        },
        400,
      );
    }
    targetSlug = slug;
  }

  const folder = path.resolve(root, targetSlug);
  const rel = path.relative(path.resolve(root), folder);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    return jsonReply({ ok: false, error: "Đường dẫn bài không hợp lệ." }, 400);
  }

  // Đảm bảo thư mục bài tồn tại
  try {
    const info = await lstat(folder);
    if (!info.isDirectory()) {
      return jsonReply({ ok: false, error: "Thư mục bài không hợp lệ." }, 400);
    }
  } catch {
    await mkdir(folder, { recursive: true });
  }

  // Kiểm tra lock trước khi ghi đè file trên đĩa (tránh ghi đè khi đang chạy lượt khác)
  const existingRun = await readRunState(root, targetSlug, "import");
  if (existingRun.active) {
    return jsonReply({ ok: false, error: "Bài đang chạy một lượt khác; chờ xong rồi thử lại." }, 409);
  }

  const audioDir = path.join(folder, "audio");
  await mkdir(audioDir, { recursive: true });
  let sourceWav: string | null = null;
  if (audioBytes) {
    sourceWav = path.join(audioDir, "source.wav");
    await writeFile(sourceWav, audioBytes);
  }
  let sourceVideoPath: string | null = null;
  if (videoBytes && videoExt) {
    sourceVideoPath = path.join(audioDir, `source-video${videoExt}`);
    await writeFile(sourceVideoPath, videoBytes);
  }

  await writeConsent(folder, {
    ext: consentCheck.ext,
    mimeType: consentCheck.mimeType,
    bytes: consentBytes,
    speakerName,
  });

  const extraArgs = [
    ...(sourceWav ? [sourceWav] : []),
    ...(sourceVideoPath ? ["--video", sourceVideoPath] : []),
    ...(mode === "script"
      ? ["--script", path.join(folder, "script.json")]
      : ["--cefr", cefr]),
    "--speaker",
    speakerName,
  ];
  const started = await startImportRun(
    root,
    targetSlug,
    { provider, hasScript: mode === "script", force: true },
    extraArgs,
  );
  if (!started.ok) {
    const isLocked = started.error.includes("đang chạy");
    return jsonReply({ ok: false, error: started.error }, isLocked ? 409 : 500);
  }

  return jsonReply({ ok: true, slug: targetSlug }, 202);
}
