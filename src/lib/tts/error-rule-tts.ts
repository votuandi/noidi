import { createHash } from "node:crypto";
import { lessonMediaUrl, putObject } from "../storage/objects";

export const DEFAULT_TTS_VOICE = "en-US-JennyNeural";
export const MAX_TTS_TEXT_LENGTH = 250;
const AZURE_TTS_TIMEOUT_MS = 8000;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SLOT_REGEX = /^[a-z0-9_-]{1,32}$/;

export type ErrorRuleTtsProvider = "azure" | "fake";
export type ErrorRuleTtsErrorCode = "invalid" | "unavailable" | "provider_error";

export class ErrorRuleTtsError extends Error {
  readonly code: ErrorRuleTtsErrorCode;
  readonly status: number;

  constructor(code: ErrorRuleTtsErrorCode, message: string, status: number) {
    super(message);
    this.name = "ErrorRuleTtsError";
    this.code = code;
    this.status = status;
  }
}

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildTtsSsml(text: string, voice: string = DEFAULT_TTS_VOICE): string {
  const safeVoice = escapeXml(voice);
  const safeText = escapeXml(text.trim());
  return [
    `<speak version="1.0" xml:lang="en-US">`,
    `<voice xml:lang="en-US" name="${safeVoice}">${safeText}</voice>`,
    `</speak>`,
  ].join("");
}

/**
 * Dựng chuỗi khung MPEG-1 Layer 3 128 kbps 44.1 kHz (mỗi khung 417 byte) tĩnh hợp lệ
 * dùng khi NOIDI_TTS_FAKE=1 để phát thử trên trình duyệt mà không gọi mạng ngoài.
 */
export function buildFakeMp3Bytes(text: string): Uint8Array {
  const frameSize = 417;
  const frameCount = Math.min(40, Math.max(18, Math.ceil(text.trim().length / 6) + 12));
  const buffer = new Uint8Array(frameSize * frameCount);
  for (let i = 0; i < frameCount; i += 1) {
    const offset = i * frameSize;
    buffer[offset] = 0xff;
    buffer[offset + 1] = 0xfb;
    buffer[offset + 2] = 0x90;
    buffer[offset + 3] = 0x00;
  }
  return buffer;
}

export function resolveErrorRuleTtsProvider(): ErrorRuleTtsProvider | null {
  const key = process.env.AZURE_SPEECH_KEY?.trim() ?? "";
  const region = process.env.AZURE_SPEECH_REGION?.trim() ?? "";
  if (key && region) return "azure";
  if (process.env.NOIDI_TTS_FAKE === "1") return "fake";
  return null;
}

function redactSecret(message: string, secret: string): string {
  if (!secret) return message;
  return message.split(secret).join("[REDACTED]");
}

async function fetchAzureTtsAudio(
  text: string,
  voice: string,
  fetchImpl: typeof fetch,
): Promise<Uint8Array> {
  const key = process.env.AZURE_SPEECH_KEY?.trim() ?? "";
  const region = process.env.AZURE_SPEECH_REGION?.trim() ?? "";
  if (!key || !region) {
    throw new ErrorRuleTtsError(
      "unavailable",
      "Chưa cấu hình AZURE_SPEECH_KEY / AZURE_SPEECH_REGION để tạo audio.",
      503,
    );
  }

  const endpoint = `https://${encodeURIComponent(region)}.tts.speech.microsoft.com/cognitiveservices/v1`;
  const ssml = buildTtsSsml(text, voice);

  let response: Response;
  try {
    response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "noidi-admin-tts",
      },
      body: ssml,
      signal: AbortSignal.timeout(AZURE_TTS_TIMEOUT_MS),
    });
  } catch (error) {
    const detail = error instanceof Error ? redactSecret(error.message, key) : "lỗi mạng";
    throw new ErrorRuleTtsError(
      "provider_error",
      `Không kết nối được dịch vụ tạo audio Azure (${detail}).`,
      502,
    );
  }

  if (!response.ok) {
    throw new ErrorRuleTtsError(
      "provider_error",
      `Dịch vụ tạo audio Azure trả mã ${response.status}.`,
      502,
    );
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength === 0) {
    throw new ErrorRuleTtsError(
      "provider_error",
      "Dịch vụ tạo audio trả về tệp rỗng.",
      502,
    );
  }

  return bytes;
}

export interface SynthesizeErrorRuleAudioInput {
  slug: string;
  slot: string;
  text: string;
  voice?: string;
  fetchImpl?: typeof fetch;
}

export interface SynthesizeErrorRuleAudioResult {
  audioPath: string;
  audioUrl: string;
  provider: ErrorRuleTtsProvider;
}

export async function synthesizeErrorRuleAudio(
  input: SynthesizeErrorRuleAudioInput,
): Promise<SynthesizeErrorRuleAudioResult> {
  const slug = input.slug?.trim().toLowerCase() ?? "";
  if (!slug || slug.length > 80 || !SLUG_REGEX.test(slug)) {
    throw new ErrorRuleTtsError("invalid", "Slug luật không hợp lệ.", 400);
  }

  const slot = input.slot?.trim().toLowerCase() ?? "";
  if (!slot || !SLOT_REGEX.test(slot)) {
    throw new ErrorRuleTtsError("invalid", "Vị trí audio (slot) không hợp lệ.", 400);
  }

  const text = input.text?.trim() ?? "";
  if (!text || text.length > MAX_TTS_TEXT_LENGTH) {
    throw new ErrorRuleTtsError(
      "invalid",
      `Nội dung tạo audio cần dài từ 1 đến ${MAX_TTS_TEXT_LENGTH} ký tự.`,
      400,
    );
  }

  const provider = resolveErrorRuleTtsProvider();
  if (!provider) {
    throw new ErrorRuleTtsError(
      "unavailable",
      "Chưa cấu hình TTS. Cần đặt AZURE_SPEECH_KEY & AZURE_SPEECH_REGION (hoặc NOIDI_TTS_FAKE=1 ở môi trường dev).",
      503,
    );
  }

  const voice = input.voice?.trim() || DEFAULT_TTS_VOICE;
  const bytes =
    provider === "fake"
      ? buildFakeMp3Bytes(text)
      : await fetchAzureTtsAudio(text, voice, input.fetchImpl ?? fetch);

  const hash = createHash("sha256").update(`${voice}:${text}`).digest("hex").slice(0, 10);
  const audioPath = `error-rules/${slug}/${slot}-${hash}.mp3`;
  await putObject("lessons", audioPath, bytes, { overwrite: true });

  return {
    audioPath,
    audioUrl: lessonMediaUrl(audioPath),
    provider,
  };
}
