import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AzurePronunciationAdapter,
  clearAzureStsTokenCache,
  parseAzureAssessmentJson,
} from "./azure";
import { ScoringError } from "./types";
import { encodeWav16kMono } from "./wav";

function makeSampleWav(): Uint8Array {
  return encodeWav16kMono(new Float32Array(16_000), 16_000);
}

const SAMPLE_AZURE_RESPONSE = {
  RecognitionStatus: "Success",
  NBest: [
    {
      PronScore: 82.4,
      AccuracyScore: 84.5,
      FluencyScore: 88.0,
      CompletenessScore: 90.0,
      ProsodyScore: 76.2,
      Words: [
        {
          Word: "think",
          Offset: 1_200_000, // 120 ms
          Duration: 4_500_000, // 450 ms -> end 570 ms
          AccuracyScore: 45,
          ErrorType: "Mispronunciation",
          Phonemes: [
            { Phoneme: "TH", AccuracyScore: 22 },
            { Phoneme: "IH1", AccuracyScore: 88 },
            { Phoneme: "NG", AccuracyScore: 91 },
            { Phoneme: "k", AccuracyScore: 95 },
          ],
        },
        {
          Word: "about",
          Offset: 5_800_000,
          Duration: 3_000_000,
          AccuracyScore: 0,
          ErrorType: "Omission",
          Phonemes: [],
        },
        {
          Word: "uh",
          Offset: 8_900_000,
          Duration: 1_100_000,
          AccuracyScore: 0,
          ErrorType: "Insertion",
          Phonemes: [],
        },
      ],
    },
  ],
};

describe("parseAzureAssessmentJson", () => {
  it("chuẩn hóa đủ điểm tổng, 4 thành phần, từ (sai/thiếu/thừa, ms) và âm vị IPA", () => {
    const result = parseAzureAssessmentJson(
      SAMPLE_AZURE_RESPONSE,
      "think about",
      "en-US",
      { latencyMs: 612, audioSeconds: 1.0 },
    );

    expect(result.provider).toBe("azure");
    expect(result.overall).toBe(82.4);
    expect(result.accuracy).toBe(84.5);
    expect(result.fluency).toBe(88);
    expect(result.completeness).toBe(90);
    expect(result.prosody).toBe(76.2);
    expect(result.latencyMs).toBe(612);
    expect(result.audioSeconds).toBe(1);

    expect(result.words).toHaveLength(3);
    expect(result.words[0]).toEqual({
      index: 0,
      word: "think",
      score: 45,
      errorType: "mispronunciation",
      startMs: 120,
      endMs: 570,
      phonemes: [
        { phoneme: "θ", score: 22 },
        { phoneme: "ɪ", score: 88 },
        { phoneme: "ŋ", score: 91 },
        { phoneme: "k", score: 95 },
      ],
    });
    expect(result.words[1]?.errorType).toBe("omission");
    expect(result.words[2]?.errorType).toBe("insertion");
  });
});

describe("AzurePronunciationAdapter", () => {
  beforeEach(() => {
    clearAzureStsTokenCache();
  });

  it("chỉ gửi 3 header tối thiểu sang Azure STT và tái sử dụng STS token trong 9 phút", async () => {
    let now = 1_700_000_000_000;
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.includes("/sts/v1.0/issueToken")) {
        return new Response("sts-token-123", { status: 200 });
      }
      const headers = new Headers(init?.headers);
      expect([...headers.keys()].sort()).toEqual([
        "authorization",
        "content-type",
        "pronunciation-assessment",
      ]);
      expect(headers.get("authorization")).toBe("Bearer sts-token-123");
      return new Response(JSON.stringify(SAMPLE_AZURE_RESPONSE), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const adapter = new AzurePronunciationAdapter({
      apiKey: "secret-azure-key-xyz",
      region: "southeastasia",
      fetchFn: fetchMock,
      nowFn: () => now,
    });

    await adapter.assess(makeSampleWav(), "think about", "en-US");
    now += 5 * 60_000; // còn hạn 9 phút
    await adapter.assess(makeSampleWav(), "think about", "en-US");

    // 1 lần STS + 2 lần STT = 3 lần gọi
    expect(fetchMock).toHaveBeenCalledTimes(3);

    now += 5 * 60_000; // quá 9 phút -> phải lấy STS mới
    await adapter.assess(makeSampleWav(), "think about", "en-US");
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("báo ScoringError('timeout') khi quá thời gian chờ", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
      return await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(init.signal?.reason ?? new DOMException("Aborted", "AbortError"));
        });
      });
    });

    const adapter = new AzurePronunciationAdapter({
      apiKey: "secret-azure-key-xyz",
      region: "southeastasia",
      fetchFn: fetchMock,
    });

    await expect(
      adapter.assess(makeSampleWav(), "hello", "en-US", { timeoutMs: 30 }),
    ).rejects.toMatchObject({
      code: "timeout",
      status: 504,
    });
  });

  it("lọc sạch apiKey khỏi thông báo lỗi mạng hoặc lỗi upstream", async () => {
    const secret = "super-secret-azure-key-999";
    const fetchMock = vi.fn<typeof fetch>(async () => {
      throw new TypeError(`Failed request with key ${secret}`);
    });

    const adapter = new AzurePronunciationAdapter({
      apiKey: secret,
      region: "southeastasia",
      fetchFn: fetchMock,
    });

    try {
      await adapter.assess(makeSampleWav(), "hello", "en-US");
      expect.unreachable("phải ném lỗi");
    } catch (err) {
      expect(err).toBeInstanceOf(ScoringError);
      expect((err as ScoringError).code).toBe("network");
      expect((err as ScoringError).message).not.toContain(secret);
      expect((err as ScoringError).message).toContain("[REDACTED]");
    }
  });
});
