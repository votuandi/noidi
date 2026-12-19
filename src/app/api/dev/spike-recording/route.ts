import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { getTelemetryEnv, isDevToolsEnabled } from "../../../../lib/analytics/env";
import { resolveAppOrigin } from "../../../../lib/auth/origin";
import { getCurrentUser } from "../../../../lib/auth/session";
import { ScoringError } from "../../../../lib/scoring/types";
import { parseWavInfo } from "../../../../lib/scoring/wav";

const HEADERS = { "Cache-Control": "no-store" };
const MAX_SPIKE_WAV_BYTES = 5 * 1024 * 1024;
const MAX_SPIKE_AUDIO_SECONDS = 60;
const SPIKE_FILENAME_PATTERN = /^s(0[1-9]|1[0-9]|20)-(correct|error)\.wav$/;

function jsonReply(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: HEADERS });
}

function emptyReply(status: number): Response {
  return new Response(null, { status, headers: HEADERS });
}

export async function POST(request: Request): Promise<Response> {
  const env = getTelemetryEnv();
  if (
    !isDevToolsEnabled(env.appEnv) ||
    env.appEnv !== "local" ||
    process.env.NODE_ENV === "production"
  ) {
    return emptyReply(404);
  }

  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) {
    return emptyReply(403);
  }

  const user = await getCurrentUser();
  if (!user) return emptyReply(401);

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonReply({ code: "invalid", message: "Dữ liệu gửi lên không hợp lệ." }, 400);
  }

  const rawFileName = formData.get("fileName");
  const fileName = typeof rawFileName === "string" ? rawFileName.trim() : "";
  if (!SPIKE_FILENAME_PATTERN.test(fileName)) {
    return jsonReply(
      {
        code: "invalid",
        message: "Tên tệp phải theo dạng s01-correct.wav đến s20-error.wav.",
      },
      400,
    );
  }

  const audioField = formData.get("audio");
  if (!(audioField instanceof Blob)) {
    return jsonReply({ code: "invalid_audio", message: "Thiếu tệp WAV." }, 400);
  }

  if (audioField.size > MAX_SPIKE_WAV_BYTES) {
    return jsonReply({ code: "invalid_audio", message: "Tệp WAV vượt quá 5 MB." }, 413);
  }

  const bytes = new Uint8Array(await audioField.arrayBuffer());
  let wavInfo: ReturnType<typeof parseWavInfo>;
  try {
    wavInfo = parseWavInfo(bytes, {
      maxBytes: MAX_SPIKE_WAV_BYTES,
      maxSeconds: MAX_SPIKE_AUDIO_SECONDS,
    });
  } catch (err) {
    if (err instanceof ScoringError) {
      return jsonReply(
        { code: "invalid_audio", message: err.message },
        err.status === 413 ? 413 : 400,
      );
    }
    return jsonReply({ code: "invalid_audio", message: "Tệp WAV không hợp lệ." }, 400);
  }

  const rawDir = path.resolve(process.cwd(), "spikes/pronunciation/recordings/raw");
  const resolved = path.resolve(rawDir, fileName);
  if (!resolved.startsWith(`${rawDir}${path.sep}`)) {
    return jsonReply({ code: "invalid", message: "Đường dẫn tệp không hợp lệ." }, 400);
  }

  await mkdir(rawDir, { recursive: true });
  await writeFile(resolved, bytes);

  return jsonReply(
    {
      saved: true,
      path: `spikes/pronunciation/recordings/raw/${fileName}`,
      durationMs: wavInfo.durationMs,
    },
    200,
  );
}
