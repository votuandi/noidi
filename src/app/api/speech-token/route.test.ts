import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  getCurrentUserMock,
  withUserMock,
  getActiveSpeechConfigMock,
  getUserSpeechQuotaMock,
  listAvailableSpeechProvidersMock,
} = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
  withUserMock: vi.fn(),
  getActiveSpeechConfigMock: vi.fn(),
  getUserSpeechQuotaMock: vi.fn(),
  listAvailableSpeechProvidersMock: vi.fn(),
}));

vi.mock("../../../lib/auth/session", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("../../../lib/db", () => ({
  withUser: withUserMock,
}));

vi.mock("../../../lib/scoring", () => ({
  listAvailableSpeechProviders: listAvailableSpeechProvidersMock,
}));

vi.mock("../../../lib/scoring/quota", () => ({
  DEFAULT_TIMEZONE: "Asia/Ho_Chi_Minh",
  getActiveSpeechConfig: getActiveSpeechConfigMock,
  getUserSpeechQuota: getUserSpeechQuotaMock,
}));

import { POST } from "./route";

function makeReq(origin = "http://localhost:3000"): Request {
  return new Request("http://localhost:3000/api/speech-token", {
    method: "POST",
    headers: { origin },
  });
}

describe("POST /api/speech-token", () => {
  const originalSecret = process.env.AUTH_SECRET;
  const originalAzureKey = process.env.AZURE_SPEECH_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.AUTH_SECRET = "test-secret-for-speech-token-route";
    process.env.AZURE_SPEECH_KEY = "super-secret-azure-key-do-not-leak";
    getCurrentUserMock.mockResolvedValue({ id: "user-1", email: "a@b.com" });
    withUserMock.mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh" });
    getActiveSpeechConfigMock.mockResolvedValue({ provider: "azure", dailyLimitSeconds: 300 });
    listAvailableSpeechProvidersMock.mockReturnValue([
      { name: "azure", label: "Azure Speech", isFake: false },
    ]);
    getUserSpeechQuotaMock.mockResolvedValue({
      usedSeconds: 12,
      dailyLimitSeconds: 300,
      remainingSeconds: 288,
      exceeded: false,
    });
  });

  afterEach(() => {
    process.env.AUTH_SECRET = originalSecret;
    process.env.AZURE_SPEECH_KEY = originalAzureKey;
  });

  it("chặn 403 khi sai Origin và 401 khi chưa đăng nhập", async () => {
    const badOrigin = await POST(makeReq("https://evil.example"));
    expect(badOrigin.status).toBe(403);

    getCurrentUserMock.mockResolvedValueOnce(null);
    const unauth = await POST(makeReq());
    expect(unauth.status).toBe(401);
  });

  it("trả 200 kèm token TTL ≤ 600s, Cache-Control: no-store và không lộ AZURE_SPEECH_KEY", async () => {
    const res = await POST(makeReq());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");

    const text = await res.text();
    expect(text).not.toContain("super-secret-azure-key-do-not-leak");

    const data = JSON.parse(text);
    expect(typeof data.token).toBe("string");
    expect(data.ttlSeconds).toBeLessThanOrEqual(600);
    expect(data.provider).toBe("azure");
    expect(data.usedSeconds).toBe(12);
    expect(data.dailyLimitSeconds).toBe(300);
    expect(data.remainingSeconds).toBe(288);
  });

  it("trả 429 khi đã dùng hết hạn mức ngày và 503 khi provider chưa sẵn sàng", async () => {
    getUserSpeechQuotaMock.mockResolvedValueOnce({
      usedSeconds: 30,
      dailyLimitSeconds: 30,
      remainingSeconds: 0,
      exceeded: true,
    });
    const limited = await POST(makeReq());
    expect(limited.status).toBe(429);
    const body = await limited.json();
    expect(body.code).toBe("quota_exceeded");
    expect(body.remainingSeconds).toBe(0);

    listAvailableSpeechProvidersMock.mockReturnValueOnce([]);
    const unavail = await POST(makeReq());
    expect(unavail.status).toBe(503);
  });
});
