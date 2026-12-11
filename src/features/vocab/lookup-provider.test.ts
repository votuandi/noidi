import { describe, expect, it, vi } from "vitest";
import { createInFlightCoordinator, fetchExternalLookup } from "./lookup-provider";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("fetchExternalLookup", () => {
  it("trả unavailable và không gọi fetch khi NOIDI_LOOKUP_ENABLED đóng", async () => {
    const fetchMock = vi.fn();
    const res = await fetchExternalLookup({
      term: "staging",
      contextText: "Staging is down.",
      payloadIpa: null,
      isPhrase: false,
      fetchImpl: fetchMock as unknown as typeof fetch,
      env: { NOIDI_LOOKUP_ENABLED: "0", OPENAI_API_KEY: "sk-test" },
    });
    expect(res).toEqual({ kind: "unavailable" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("trả kết quả mẫu khi NOIDI_LOOKUP_FAKE=1", async () => {
    const fetchMock = vi.fn();
    const res = await fetchExternalLookup({
      term: "stand up",
      contextText: "Let's stand up.",
      payloadIpa: "/stænd ʌp/",
      isPhrase: true,
      fetchImpl: fetchMock as unknown as typeof fetch,
      env: { NOIDI_LOOKUP_FAKE: "1" },
    });
    expect(res).toEqual({
      kind: "ok",
      ipa: "/stænd ʌp/",
      meaningVi: "Nghĩa tự động (mẫu)",
      meaningSource: "auto_ai",
      providerModel: "fake",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("từ đơn gọi Free Dictionary + OpenAI với header sạch và store:false, ưu tiên payloadIpa", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchMock: typeof fetch = async (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.startsWith("https://api.dictionaryapi.dev/")) {
        return jsonResponse([
          {
            phonetic: "/ˈsteɪdʒɪŋ/",
            meanings: [{ definitions: [{ definition: "A pre-production environment." }] }],
          },
        ]);
      }
      return jsonResponse({
        output: [
          {
            content: [
              {
                type: "output_text",
                text: JSON.stringify({ meaning_vi: "Môi trường thử nghiệm", ipa: "/wrong/" }),
              },
            ],
          },
        ],
      });
    };

    const res = await fetchExternalLookup({
      term: "staging",
      contextText: "Staging is ready.",
      payloadIpa: "/ˈsteɪ.dʒɪŋ/",
      isPhrase: false,
      fetchImpl: fetchMock,
      env: {
        NOIDI_LOOKUP_ENABLED: "1",
        OPENAI_API_KEY: "sk-secret-key",
        NOIDI_LOOKUP_MODEL: "gpt-4.1-mini",
      },
    });

    expect(res).toEqual({
      kind: "ok",
      ipa: "/ˈsteɪ.dʒɪŋ/",
      meaningVi: "Môi trường thử nghiệm",
      meaningSource: "auto_dict",
      providerModel: "gpt-4.1-mini",
    });

    expect(calls).toHaveLength(2);
    expect(calls[0].url).toBe("https://api.dictionaryapi.dev/api/v2/entries/en/staging");
    expect(Object.keys((calls[0].init?.headers ?? {}) as Record<string, string>)).toEqual(["Accept"]);

    expect(calls[1].url).toBe("https://api.openai.com/v1/responses");
    const openaiHeaders = (calls[1].init?.headers ?? {}) as Record<string, string>;
    expect(Object.keys(openaiHeaders).sort()).toEqual(["Authorization", "Content-Type"]);
    expect(openaiHeaders.Authorization).toBe("Bearer sk-secret-key");

    const parsedBody = JSON.parse(String(calls[1].init?.body));
    expect(parsedBody.store).toBe(false);
    expect(parsedBody.model).toBe("gpt-4.1-mini");
    expect(parsedBody.text.format.strict).toBe(true);
  });

  it("cụm từ bỏ qua Free Dictionary và trả meaningSource=auto_ai", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        output: [
          {
            content: [
              {
                type: "output_text",
                text: JSON.stringify({ meaning_vi: "Họp nhanh đầu ngày", ipa: "/stænd ʌp/" }),
              },
            ],
          },
        ],
      }),
    );

    const res = await fetchExternalLookup({
      term: "stand up",
      contextText: "We have a stand up at nine.",
      payloadIpa: null,
      isPhrase: true,
      fetchImpl: fetchMock as unknown as typeof fetch,
      env: { NOIDI_LOOKUP_ENABLED: "1", OPENAI_API_KEY: "sk-test" },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res).toEqual({
      kind: "ok",
      ipa: "/stænd ʌp/",
      meaningVi: "Họp nhanh đầu ngày",
      meaningSource: "auto_ai",
      providerModel: "gpt-4.1-mini",
    });
  });

  it("trả failed khi OpenAI trả refusal hoặc HTTP lỗi hoặc timeout", async () => {
    const refusalFetch = vi.fn(async () =>
      jsonResponse({ output: [{ content: [{ type: "refusal", refusal: "nope" }] }] }),
    );
    expect(
      await fetchExternalLookup({
        term: "stand up",
        contextText: "We stand up.",
        payloadIpa: null,
        isPhrase: true,
        fetchImpl: refusalFetch as unknown as typeof fetch,
        env: { NOIDI_LOOKUP_ENABLED: "1", OPENAI_API_KEY: "sk-test" },
      }),
    ).toEqual({ kind: "failed" });

    const errorFetch = vi.fn(async () => new Response("err", { status: 502 }));
    expect(
      await fetchExternalLookup({
        term: "stand up",
        contextText: "We stand up.",
        payloadIpa: null,
        isPhrase: true,
        fetchImpl: errorFetch as unknown as typeof fetch,
        env: { NOIDI_LOOKUP_ENABLED: "1", OPENAI_API_KEY: "sk-test" },
      }),
    ).toEqual({ kind: "failed" });

    const slowFetch: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      });
    expect(
      await fetchExternalLookup({
        term: "stand up",
        contextText: "We stand up.",
        payloadIpa: null,
        isPhrase: true,
        fetchImpl: slowFetch,
        env: { NOIDI_LOOKUP_ENABLED: "1", OPENAI_API_KEY: "sk-test" },
        totalTimeoutMs: 100,
      }),
    ).toEqual({ kind: "failed" });
  });
});

describe("createInFlightCoordinator", () => {
  it("gộp request trùng cacheKey và giới hạn tối đa 2 miss đồng thời mỗi user", async () => {
    const coord = createInFlightCoordinator(2);
    let resolve1!: (v: string) => void;
    let resolve2!: (v: string) => void;
    const task1 = vi.fn(() => new Promise<string>((r) => { resolve1 = r; }));
    const task2 = vi.fn(() => new Promise<string>((r) => { resolve2 = r; }));
    const task3 = vi.fn(async () => "third");

    const p1a = coord.run("u1", "k1", task1);
    const p1b = coord.run("u1", "k1", task1);
    const p2 = coord.run("u1", "k2", task2);
    const p3 = await coord.run("u1", "k3", task3);

    expect(p3).toEqual({ status: "rate_limited" });
    expect(task1).toHaveBeenCalledTimes(1);
    expect(task3).not.toHaveBeenCalled();

    resolve1("one");
    resolve2("two");
    expect(await p1a).toEqual({ status: "ok", value: "one" });
    expect(await p1b).toEqual({ status: "ok", value: "one" });
    expect(await p2).toEqual({ status: "ok", value: "two" });

    // Sau khi hoàn tất, user được gọi lại
    expect(await coord.run("u1", "k3", task3)).toEqual({ status: "ok", value: "third" });
  });
});
