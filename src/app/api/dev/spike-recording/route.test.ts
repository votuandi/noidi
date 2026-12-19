import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodeWav16kMono } from "../../../../lib/scoring/wav";

const { getCurrentUserMock, mkdirMock, writeFileMock, getTelemetryEnvMock } = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
  mkdirMock: vi.fn(),
  writeFileMock: vi.fn(),
  getTelemetryEnvMock: vi.fn(),
}));

vi.mock("../../../../lib/auth/session", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("node:fs/promises", () => ({
  mkdir: mkdirMock,
  writeFile: writeFileMock,
}));

vi.mock("../../../../lib/analytics/env", async () => {
  const actual = await vi.importActual<typeof import("../../../../lib/analytics/env")>(
    "../../../../lib/analytics/env",
  );
  return {
    ...actual,
    getTelemetryEnv: getTelemetryEnvMock,
  };
});

import { POST } from "./route";

function makeWavBlob(): Blob {
  const wav = encodeWav16kMono(new Float32Array(16_000), 16_000);
  return new Blob([Uint8Array.from(wav)], { type: "audio/wav" });
}

function makeReq(fileName: string, audio: Blob = makeWavBlob()): Request {
  const form = new FormData();
  form.set("fileName", fileName);
  form.set("audio", audio, fileName);
  return new Request("http://localhost:3000/api/dev/spike-recording", {
    method: "POST",
    headers: { origin: "http://localhost:3000" },
    body: form,
  });
}

describe("POST /api/dev/spike-recording", () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NODE_ENV", "test");
    getTelemetryEnvMock.mockReturnValue({
      posthogKey: null,
      posthogHost: "/ingest",
      sentryDsn: null,
      appEnv: "local",
      release: "noidi@0.0.0+local",
    });
    getCurrentUserMock.mockResolvedValue({ id: "user-1", email: "dev@noidi.vn" });
    mkdirMock.mockResolvedValue(undefined);
    writeFileMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.stubEnv("NODE_ENV", originalNodeEnv ?? "test");
  });

  it("đóng mặc định (404) ở production hoặc khi không phải local", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const prodRes = await POST(makeReq("s01-correct.wav"));
    expect(prodRes.status).toBe(404);

    vi.stubEnv("NODE_ENV", "test");
    getTelemetryEnvMock.mockReturnValueOnce({
      posthogKey: null,
      posthogHost: "/ingest",
      sentryDsn: null,
      appEnv: "production",
      release: "noidi@0.0.0",
    });
    const nonLocal = await POST(makeReq("s01-correct.wav"));
    expect(nonLocal.status).toBe(404);
  });

  it("chấp nhận s01-correct.wav hợp lệ và lưu vào spikes/pronunciation/recordings/raw/", async () => {
    const res = await POST(makeReq("s01-correct.wav"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toEqual({
      saved: true,
      path: "spikes/pronunciation/recordings/raw/s01-correct.wav",
      durationMs: 1000,
    });
    expect(mkdirMock).toHaveBeenCalledTimes(1);
    expect(writeFileMock).toHaveBeenCalledTimes(1);
  });

  it("chặn path traversal, tên file sai quy ước và WAV hỏng", async () => {
    const traversal = await POST(makeReq("../evil.wav"));
    expect(traversal.status).toBe(400);

    const outOfRange = await POST(makeReq("s21-correct.wav"));
    expect(outOfRange.status).toBe(400);

    const badWav = await POST(
      makeReq("s02-error.wav", new Blob([new Uint8Array(64)], { type: "audio/wav" })),
    );
    expect(badWav.status).toBe(400);
    expect(writeFileMock).not.toHaveBeenCalled();
  });
});
