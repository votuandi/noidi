import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ErrorRuleTtsError,
  buildFakeMp3Bytes,
  buildTtsSsml,
  escapeXml,
  resolveErrorRuleTtsProvider,
  synthesizeErrorRuleAudio,
} from "./error-rule-tts";

let storageDir: string;

beforeEach(async () => {
  storageDir = await mkdtemp(path.join(os.tmpdir(), "noidi-tts-"));
  vi.stubEnv("STORAGE_DIR", storageDir);
  vi.stubEnv("STORAGE_DRIVER", "local");
  vi.stubEnv("AZURE_SPEECH_KEY", "");
  vi.stubEnv("AZURE_SPEECH_REGION", "");
  vi.stubEnv("NOIDI_TTS_FAKE", "");
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(storageDir, { recursive: true, force: true });
});

describe("error-rule-tts", () => {
  it("escape ký tự XML/SSML đặc biệt an toàn", () => {
    expect(escapeXml(`<script>&"'</script>`)).toBe(
      "&lt;script&gt;&amp;&quot;&apos;&lt;/script&gt;",
    );
    const ssml = buildTtsSsml(`Let's check "A & B" <now>`);
    expect(ssml).toContain("Let&apos;s check &quot;A &amp; B&quot; &lt;now&gt;");
    expect(ssml).not.toContain("<now>");
  });

  it("fail-closed khi thiếu cả Azure key và NOIDI_TTS_FAKE=1 (kể cả khi bằng 0)", async () => {
    expect(resolveErrorRuleTtsProvider()).toBeNull();
    await expect(
      synthesizeErrorRuleAudio({ slug: "missing-final-s", slot: "d1", text: "He works late." }),
    ).rejects.toMatchObject({ code: "unavailable", status: 503 });

    vi.stubEnv("NOIDI_TTS_FAKE", "0");
    expect(resolveErrorRuleTtsProvider()).toBeNull();
    await expect(
      synthesizeErrorRuleAudio({ slug: "missing-final-s", slot: "d1", text: "He works late." }),
    ).rejects.toMatchObject({ code: "unavailable", status: 503 });
  });

  it("từ chối text rỗng, quá 250 ký tự hoặc slot sai", async () => {
    vi.stubEnv("NOIDI_TTS_FAKE", "1");
    await expect(
      synthesizeErrorRuleAudio({ slug: "missing-final-s", slot: "d1", text: "   " }),
    ).rejects.toMatchObject({ code: "invalid", status: 400 });
    await expect(
      synthesizeErrorRuleAudio({
        slug: "missing-final-s",
        slot: "d1",
        text: "a".repeat(251),
      }),
    ).rejects.toMatchObject({ code: "invalid", status: 400 });
    await expect(
      synthesizeErrorRuleAudio({ slug: "missing-final-s", slot: "../bad", text: "Hello" }),
    ).rejects.toMatchObject({ code: "invalid", status: 400 });
  });

  it("tạo MP3 giả hợp lệ và lưu vào kho lessons khi NOIDI_TTS_FAKE=1", async () => {
    vi.stubEnv("NOIDI_TTS_FAKE", "1");
    const fake = buildFakeMp3Bytes("He works on Tuesday.");
    expect(fake[0]).toBe(0xff);
    expect(fake[1]).toBe(0xfb);

    const res = await synthesizeErrorRuleAudio({
      slug: "missing-final-s",
      slot: "d1",
      text: "He works on Tuesday.",
    });
    expect(res.provider).toBe("fake");
    expect(res.audioPath).toMatch(/^error-rules\/missing-final-s\/d1-[0-9a-f]{10}\.mp3$/);
    expect(res.audioUrl).toBe(`/media/lessons/${res.audioPath}`);

    const saved = await readFile(path.join(storageDir, "lessons", res.audioPath));
    expect(saved[0]).toBe(0xff);
    expect(saved[1]).toBe(0xfb);
  });

  it("gọi Azure REST đúng header, không gửi PII và redact key nếu lỗi mạng", async () => {
    vi.stubEnv("AZURE_SPEECH_KEY", "super-secret-azure-key");
    vi.stubEnv("AZURE_SPEECH_REGION", "southeastasia");

    const fetchOk = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toBe(
        "https://southeastasia.tts.speech.microsoft.com/cognitiveservices/v1",
      );
      const headers = init?.headers as Record<string, string>;
      expect(headers["Ocp-Apim-Subscription-Key"]).toBe("super-secret-azure-key");
      expect(headers["X-Microsoft-OutputFormat"]).toBe("audio-24khz-48kbitrate-mono-mp3");
      expect(headers["Cookie"]).toBeUndefined();
      return new Response(new Uint8Array([0xff, 0xfb, 0x90, 0x00]), { status: 200 });
    });

    const result = await synthesizeErrorRuleAudio({
      slug: "missing-final-s",
      slot: "pair_0_a",
      text: "works",
      fetchImpl: fetchOk as unknown as typeof fetch,
    });
    expect(result.provider).toBe("azure");
    expect(fetchOk).toHaveBeenCalledTimes(1);

    const fetchFail = vi.fn(async () => {
      throw new Error("failed with super-secret-azure-key");
    });
    try {
      await synthesizeErrorRuleAudio({
        slug: "missing-final-s",
        slot: "d1",
        text: "works",
        fetchImpl: fetchFail as unknown as typeof fetch,
      });
      expect.unreachable("phải ném lỗi");
    } catch (error) {
      expect(error).toBeInstanceOf(ErrorRuleTtsError);
      expect((error as Error).message).not.toContain("super-secret-azure-key");
      expect((error as Error).message).toContain("[REDACTED]");
    }
  });
});
