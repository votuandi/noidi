import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentUserMock } = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: getCurrentUserMock,
}));

import { POST } from "./route";

let storageDir: string;

function makeRequest(body: unknown, origin = "http://localhost:8050") {
  return new Request("http://localhost:8050/api/admin/error-rules/tts", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(origin ? { origin } : {}),
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

beforeEach(async () => {
  storageDir = await mkdtemp(path.join(os.tmpdir(), "noidi-tts-route-"));
  vi.stubEnv("STORAGE_DIR", storageDir);
  vi.stubEnv("STORAGE_DRIVER", "local");
  vi.stubEnv("APP_URL", "http://localhost:8050");
  vi.stubEnv("NOIDI_TTS_FAKE", "1");
  vi.stubEnv("AZURE_SPEECH_KEY", "");
  vi.stubEnv("AZURE_SPEECH_REGION", "");
  getCurrentUserMock.mockReset();
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(storageDir, { recursive: true, force: true });
});

describe("POST /api/admin/error-rules/tts", () => {
  it("trả 403 khi sai Origin", async () => {
    const res = await POST(
      makeRequest({ slug: "missing-final-s", slot: "d1", text: "works" }, "https://evil.example"),
    );
    expect(res.status).toBe(403);
  });

  it("trả 401 khi chưa đăng nhập và 403 khi không phải admin", async () => {
    getCurrentUserMock.mockResolvedValueOnce(null);
    const unauth = await POST(makeRequest({ slug: "missing-final-s", slot: "d1", text: "works" }));
    expect(unauth.status).toBe(401);

    getCurrentUserMock.mockResolvedValueOnce({
      id: "u1",
      email: "user@test.local",
      isAdmin: false,
    });
    const nonAdmin = await POST(
      makeRequest({ slug: "missing-final-s", slot: "d1", text: "works" }),
    );
    expect(nonAdmin.status).toBe(403);
  });

  it("trả 400 khi text rỗng hoặc vượt 250 ký tự", async () => {
    getCurrentUserMock.mockResolvedValue({
      id: "admin-1",
      email: "admin@test.local",
      isAdmin: true,
    });
    const emptyText = await POST(makeRequest({ slug: "missing-final-s", slot: "d1", text: "  " }));
    expect(emptyText.status).toBe(400);

    const longText = await POST(
      makeRequest({ slug: "missing-final-s", slot: "d1", text: "x".repeat(251) }),
    );
    expect(longText.status).toBe(400);
  });

  it("trả 200 với audioPath, audioUrl và provider khi admin gọi hợp lệ", async () => {
    getCurrentUserMock.mockResolvedValue({
      id: "admin-1",
      email: "admin@test.local",
      isAdmin: true,
    });

    const res = await POST(
      makeRequest({ slug: "missing-final-s", slot: "d1", text: "He works on Tuesday." }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const json = (await res.json()) as {
      audioPath: string;
      audioUrl: string;
      provider: string;
    };
    expect(json.provider).toBe("fake");
    expect(json.audioPath).toMatch(/^error-rules\/missing-final-s\/d1-[0-9a-f]{10}\.mp3$/);
    expect(json.audioUrl).toBe(`/media/lessons/${json.audioPath}`);
  });
});
