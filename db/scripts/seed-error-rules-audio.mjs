// Sinh audio .mp3 cho các slot cặp từ tối thiểu & 3 câu luyện còn trống của public.vn_error_rule.
// Dùng Azure TTS (AZURE_SPEECH_KEY + AZURE_SPEECH_REGION) hoặc NOIDI_TTS_FAKE=1 ở môi trường dev.
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { connect, main, putStorageObject } from "./lib.mjs";

const DEFAULT_TTS_VOICE = "en-US-JennyNeural";
const AZURE_TTS_TIMEOUT_MS = 8_000;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function escapeXml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildTtsSsml(text, voice = DEFAULT_TTS_VOICE) {
  return [
    `<speak version="1.0" xml:lang="en-US">`,
    `<voice xml:lang="en-US" name="${escapeXml(voice)}">${escapeXml(text.trim())}</voice>`,
    `</speak>`,
  ].join("");
}

function buildFakeMp3Bytes(text) {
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

function resolveProvider() {
  const key = process.env.AZURE_SPEECH_KEY?.trim() ?? "";
  const region = process.env.AZURE_SPEECH_REGION?.trim() ?? "";
  if (key && region) return "azure";
  if (process.env.NOIDI_TTS_FAKE === "1") return "fake";
  return null;
}

function redactSecret(message, secret) {
  if (!secret) return message;
  return message.split(secret).join("[REDACTED]");
}

async function synthesizeBytes(text, provider, voice = DEFAULT_TTS_VOICE) {
  if (provider === "fake") {
    return buildFakeMp3Bytes(text);
  }

  const key = process.env.AZURE_SPEECH_KEY?.trim() ?? "";
  const region = process.env.AZURE_SPEECH_REGION?.trim() ?? "";
  const endpoint = `https://${encodeURIComponent(region)}.tts.speech.microsoft.com/cognitiveservices/v1`;
  const ssml = buildTtsSsml(text, voice);

  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "noidi-seed-error-rules-audio",
      },
      body: ssml,
      signal: AbortSignal.timeout(AZURE_TTS_TIMEOUT_MS),
    });
  } catch (error) {
    const detail = error instanceof Error ? redactSecret(error.message, key) : "lỗi mạng";
    throw new Error(`Không kết nối được Azure TTS (${detail})`);
  }

  if (!response.ok) {
    throw new Error(`Azure TTS trả mã lỗi ${response.status} cho "${text}"`);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength === 0) {
    throw new Error(`Azure TTS trả về tệp rỗng cho "${text}"`);
  }
  return bytes;
}

function buildAudioPath(slug, slot, text, voice = DEFAULT_TTS_VOICE) {
  const hash = createHash("sha256").update(`${voice}:${text.trim()}`).digest("hex").slice(0, 10);
  return `error-rules/${slug}/${slot}-${hash}.mp3`;
}

export async function seedErrorRulesAudio({ force = false, voice = DEFAULT_TTS_VOICE } = {}) {
  const provider = resolveProvider();
  if (!provider) {
    throw new Error(
      "Chưa cấu hình TTS. Cần đặt AZURE_SPEECH_KEY & AZURE_SPEECH_REGION (hoặc NOIDI_TTS_FAKE=1 ở môi trường dev).",
    );
  }

  const client = await connect();
  let updatedRules = 0;
  let generatedFiles = 0;

  try {
    const { rows } = await client.query(
      `select id, slug, minimal_pairs, drills
       from public.vn_error_rule
       order by priority asc, slug asc`,
    );

    for (const row of rows) {
      const slug = typeof row.slug === "string" ? row.slug.trim().toLowerCase() : "";
      if (!SLUG_REGEX.test(slug)) continue;

      const pairs = Array.isArray(row.minimal_pairs) ? structuredClone(row.minimal_pairs) : [];
      const drills = Array.isArray(row.drills) ? structuredClone(row.drills) : [];
      let changed = false;

      for (let i = 0; i < pairs.length; i += 1) {
        const pair = pairs[i];
        if (!pair || typeof pair !== "object") continue;

        if (typeof pair.wordA === "string" && pair.wordA.trim() && (force || !pair.audioPathA)) {
          const text = pair.wordA.trim();
          const audioPath = buildAudioPath(slug, `pair${i}_a`, text, voice);
          const bytes = await synthesizeBytes(text, provider, voice);
          await putStorageObject("lessons", audioPath, bytes, "audio/mpeg");
          pair.audioPathA = audioPath;
          changed = true;
          generatedFiles += 1;
        }

        if (typeof pair.wordB === "string" && pair.wordB.trim() && (force || !pair.audioPathB)) {
          const text = pair.wordB.trim();
          const audioPath = buildAudioPath(slug, `pair${i}_b`, text, voice);
          const bytes = await synthesizeBytes(text, provider, voice);
          await putStorageObject("lessons", audioPath, bytes, "audio/mpeg");
          pair.audioPathB = audioPath;
          changed = true;
          generatedFiles += 1;
        }
      }

      for (let i = 0; i < drills.length; i += 1) {
        const drill = drills[i];
        if (!drill || typeof drill !== "object") continue;

        if (typeof drill.text === "string" && drill.text.trim() && (force || !drill.audioPath)) {
          const text = drill.text.trim();
          const audioPath = buildAudioPath(slug, `drill${i + 1}`, text, voice);
          const bytes = await synthesizeBytes(text, provider, voice);
          await putStorageObject("lessons", audioPath, bytes, "audio/mpeg");
          drill.audioPath = audioPath;
          changed = true;
          generatedFiles += 1;
        }
      }

      if (changed) {
        await client.query(
          `update public.vn_error_rule
           set minimal_pairs = $1::jsonb, drills = $2::jsonb
           where id = $3`,
          [JSON.stringify(pairs), JSON.stringify(drills), row.id],
        );
        updatedRules += 1;
      }
    }

    console.log(
      `ĐẠT  sinh ${generatedFiles} tệp audio (${provider}) cho ${updatedRules}/${rows.length} luật phát âm`,
    );
    return { generatedFiles, updatedRules, totalRules: rows.length, provider };
  } finally {
    await client.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const force = process.argv.includes("--force");
  await main(() => seedErrorRulesAudio({ force }));
}
