import { describe, expect, it, vi } from "vitest";
import { createClientScoringAdapter } from "./client";
import type { AssessmentResult } from "./types";

const SAMPLE_RESULT: AssessmentResult = {
  provider: "fake",
  referenceText: "Hello world",
  locale: "en-US",
  overall: 90,
  accuracy: 91,
  fluency: 89,
  completeness: 100,
  prosody: 88,
  words: [],
  latencyMs: 120,
  audioSeconds: 1.5,
};

describe("createClientScoringAdapter", () => {
  it("xin token, tái sử dụng token còn hạn và gọi /api/speech-assess thành công", async () => {
    let now = 1_700_000_000_000;
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url === "/api/speech-token") {
        return new Response(
          JSON.stringify({
            token: "tok-abc",
            expiresAt: new Date(now + 600_000).toISOString(),
            ttlSeconds: 600,
            provider: "fake",
            usedSeconds: 0,
            dailyLimitSeconds: 300,
            remainingSeconds: 300,
          }),
          { status: 200 },
        );
      }
      expect(url).toBe("/api/speech-assess");
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer tok-abc");
      return new Response(
        JSON.stringify({
          result: SAMPLE_RESULT,
          quota: {
            usedSeconds: 1.5,
            dailyLimitSeconds: 300,
            remainingSeconds: 298.5,
            exceeded: false,
          },
        }),
        { status: 200 },
      );
    });

    const adapter = createClientScoringAdapter({
      fetchFn: fetchMock,
      nowFn: () => now,
    });

    const res1 = await adapter.assess(new Uint8Array([1, 2, 3]), "Hello world");
    expect(res1.overall).toBe(90);
    expect(adapter.getLastQuota()?.usedSeconds).toBe(1.5);

    now += 60_000;
    await adapter.assess(new Uint8Array([1, 2, 3]), "Hello world");
    // 1 lần /api/speech-token + 2 lần /api/speech-assess
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("ném ScoringError('quota_exceeded') kèm quota khi server trả 429", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      new Response(
        JSON.stringify({
          code: "quota_exceeded",
          message: "Hết hạn mức hôm nay",
          usedSeconds: 30,
          dailyLimitSeconds: 30,
          remainingSeconds: 0,
        }),
        { status: 429 },
      ),
    );

    const adapter = createClientScoringAdapter({ fetchFn: fetchMock });
    await expect(adapter.assess(new Uint8Array([1]), "Hello")).rejects.toMatchObject({
      code: "quota_exceeded",
      status: 429,
      quota: {
        usedSeconds: 30,
        dailyLimitSeconds: 30,
        remainingSeconds: 0,
        exceeded: true,
      },
    });
  });

  it("ném ScoringError('timeout') khi quá timeoutMs và 'network' khi mất mạng", async () => {
    const hangFetch = vi.fn<typeof fetch>(async (input, init) => {
      if (String(input) === "/api/speech-token") {
        return new Response(
          JSON.stringify({
            token: "tok",
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
            ttlSeconds: 600,
            provider: "fake",
            usedSeconds: 0,
            dailyLimitSeconds: 300,
            remainingSeconds: 300,
          }),
          { status: 200 },
        );
      }
      return await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(init.signal?.reason ?? new DOMException("Aborted", "AbortError"));
        });
      });
    });

    const slowAdapter = createClientScoringAdapter({ fetchFn: hangFetch, timeoutMs: 30 });
    await expect(slowAdapter.assess(new Uint8Array([1]), "Hello")).rejects.toMatchObject({
      code: "timeout",
      status: 504,
    });

    const offlineFetch = vi.fn<typeof fetch>(async () => {
      throw new TypeError("Failed to fetch");
    });
    const offlineAdapter = createClientScoringAdapter({ fetchFn: offlineFetch });
    await expect(offlineAdapter.assess(new Uint8Array([1]), "Hello")).rejects.toMatchObject({
      code: "network",
    });
  });

  it("gửi kèm persist, lessonSlug, segmentId, mode, chunkIndex/chunkTotal khi truyền options.persist", async () => {
    let capturedForm: FormData | null = null;
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url === "/api/speech-token") {
        return new Response(
          JSON.stringify({
            token: "tok-persist",
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
            ttlSeconds: 600,
            provider: "fake",
            usedSeconds: 0,
            dailyLimitSeconds: 300,
            remainingSeconds: 300,
          }),
          { status: 200 },
        );
      }
      capturedForm = init?.body as FormData;
      return new Response(
        JSON.stringify({
          result: { ...SAMPLE_RESULT, attemptId: "att-123" },
          attemptId: "att-123",
          quota: {
            usedSeconds: 2,
            dailyLimitSeconds: 300,
            remainingSeconds: 298,
            exceeded: false,
          },
        }),
        { status: 200 },
      );
    });

    const adapter = createClientScoringAdapter({ fetchFn: fetchMock });
    const res = await adapter.assess(new Uint8Array([1, 2, 3]), "Hello world", "en-US", {
      persist: {
        lessonSlug: "daily-standup",
        segmentId: "s3",
        mode: "repeat",
        chunkIndex: 1,
        chunkTotal: 2,
      },
    });

    expect(res.attemptId).toBe("att-123");
    expect(capturedForm).toBeInstanceOf(FormData);
    expect(capturedForm!.get("persist")).toBe("1");
    expect(capturedForm!.get("lessonSlug")).toBe("daily-standup");
    expect(capturedForm!.get("segmentId")).toBe("s3");
    expect(capturedForm!.get("mode")).toBe("repeat");
    expect(capturedForm!.get("chunkIndex")).toBe("1");
    expect(capturedForm!.get("chunkTotal")).toBe("2");
  });

  it("ném ScoringError('provider_error') thay vì 'quota_exceeded' khi 429 có code='rate_limited'", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      if (String(input) === "/api/speech-token") {
        return new Response(
          JSON.stringify({
            token: "tok-rl",
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
            ttlSeconds: 600,
            provider: "fake",
            usedSeconds: 5,
            dailyLimitSeconds: 300,
            remainingSeconds: 295,
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          code: "rate_limited",
          message: "Đang có một lượt chấm phát âm khác đang xử lý. Vui lòng đợi vài giây.",
        }),
        { status: 429 },
      );
    });

    const adapter = createClientScoringAdapter({ fetchFn: fetchMock });
    await expect(adapter.assess(new Uint8Array([1, 2]), "Hello")).rejects.toMatchObject({
      code: "provider_error",
      status: 429,
    });
  });

  it("gửi kèm purpose và level trong FormData khi truyền options.purpose và options.level", async () => {
    let capturedForm: FormData | null = null;
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      if (String(input) === "/api/speech-token") {
        return new Response(
          JSON.stringify({
            token: "tok-drill",
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
            ttlSeconds: 600,
            provider: "fake",
            usedSeconds: 0,
            dailyLimitSeconds: 300,
            remainingSeconds: 300,
          }),
          { status: 200 },
        );
      }
      capturedForm = init?.body as FormData;
      return new Response(
        JSON.stringify({
          result: { ...SAMPLE_RESULT, matchedErrorRules: [] },
          quota: {
            usedSeconds: 1.5,
            dailyLimitSeconds: 300,
            remainingSeconds: 298.5,
            exceeded: false,
          },
        }),
        { status: 200 },
      );
    });

    const adapter = createClientScoringAdapter({ fetchFn: fetchMock });
    await adapter.assess(new Uint8Array([1, 2, 3]), "He works on Monday.", "en-US", {
      purpose: "drill",
      level: "A2",
    });

    expect(capturedForm).toBeInstanceOf(FormData);
    expect(capturedForm!.get("purpose")).toBe("drill");
    expect(capturedForm!.get("level")).toBe("A2");
  });
});
