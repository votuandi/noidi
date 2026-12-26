import { mkdtemp, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentUserMock, pipelineEnabledMock, contentRootMock, runPipelineMock, startImportRunMock } =
  vi.hoisted(() => ({
    getCurrentUserMock: vi.fn(),
    pipelineEnabledMock: vi.fn(),
    contentRootMock: vi.fn(),
    runPipelineMock: vi.fn(),
    startImportRunMock: vi.fn(),
  }));

vi.mock("../../../../../lib/auth/session", () => ({
  getCurrentUser: getCurrentUserMock,
}));
vi.mock("../../../../../features/admin/pipeline/flag", () => ({
  pipelineEnabled: pipelineEnabledMock,
}));
vi.mock("../../../../../features/admin/pipeline/run", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../../../features/admin/pipeline/run")>();
  return {
    ...actual,
    contentRoot: contentRootMock,
    runPipeline: runPipelineMock,
  };
});
vi.mock("../../../../../features/admin/pipeline/runs", () => ({
  readRunState: vi.fn().mockResolvedValue({ active: null, history: [] }),
  startImportRun: startImportRunMock,
}));

import { POST } from "./route";

const ORIGIN = "http://localhost:8050";

function makeWavBytes(): Uint8Array<ArrayBuffer> {
  // Minimal valid RIFF....WAVE header
  const bytes = new Uint8Array(new ArrayBuffer(44));
  bytes.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  bytes.set([0x57, 0x41, 0x56, 0x45], 8); // WAVE
  return bytes;
}

function makePdfBytes(): Uint8Array<ArrayBuffer> {
  const encoded = new TextEncoder().encode("%PDF-1.4\n%%EOF\n");
  const out = new Uint8Array(new ArrayBuffer(encoded.byteLength));
  out.set(encoded);
  return out;
}

function makeMp4Bytes(): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(16));
  bytes.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d], 0);
  return bytes;
}

function makeRequest(form: FormData, origin = ORIGIN): Request {
  return new Request(`${ORIGIN}/api/admin/lessons/import`, {
    method: "POST",
    headers: { origin },
    body: form,
  });
}

function validFreeForm(overrides: Partial<Record<string, string | File | null>> = {}): FormData {
  const form = new FormData();
  const entries: Record<string, string | File | null> = {
    mode: "free",
    slug: "recorded-standup",
    title: "Recorded Standup",
    topic: "workplace",
    situation: "Hội thoại thu thật trong buổi họp sáng nhóm kỹ thuật.",
    cefr: "B1",
    accent: "en-US",
    speakerName: "Lan Nguyen",
    focus: "final-s",
    provider: "whisperx",
    audio: new File([makeWavBytes()], "standup.wav", { type: "audio/wav" }),
    consent: new File([makePdfBytes()], "consent.pdf", { type: "application/pdf" }),
    ...overrides,
  };
  for (const [k, v] of Object.entries(entries)) {
    if (v !== null && v !== undefined) form.append(k, v);
  }
  return form;
}

describe("POST /api/admin/lessons/import", () => {
  let tmpDir: string;
  const origFake = process.env.NOIDI_ASR_FAKE;
  const origAppUrl = process.env.APP_URL;

  beforeEach(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "noidi-import-route-"));
    process.env.APP_URL = ORIGIN;
    delete process.env.NOIDI_ASR_FAKE;
    getCurrentUserMock.mockResolvedValue({ id: "u1", email: "admin@noidi.local", isAdmin: true });
    pipelineEnabledMock.mockReturnValue(true);
    contentRootMock.mockReturnValue(tmpDir);
    runPipelineMock.mockResolvedValue({ ok: true, slug: "recorded-standup" });
    startImportRunMock.mockResolvedValue({ ok: true });
  });

  afterEach(async () => {
    if (origFake === undefined) delete process.env.NOIDI_ASR_FAKE;
    else process.env.NOIDI_ASR_FAKE = origFake;
    if (origAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = origAppUrl;
    await rm(tmpDir, { recursive: true, force: true });
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    getCurrentUserMock.mockResolvedValueOnce(null);
    const res = await POST(makeRequest(validFreeForm()));
    expect(res.status).toBe(401);
  });

  it("returns 403 for non-admin user", async () => {
    getCurrentUserMock.mockResolvedValueOnce({ id: "u2", email: "user@noidi.local", isAdmin: false });
    const res = await POST(makeRequest(validFreeForm()));
    expect(res.status).toBe(403);
  });

  it("returns 403 when NOIDI_ADMIN_PIPELINE is off", async () => {
    pipelineEnabledMock.mockReturnValueOnce(false);
    const res = await POST(makeRequest(validFreeForm()));
    expect(res.status).toBe(403);
  });

  it("returns 403 when provider=fake without NOIDI_ASR_FAKE=1 (fail-closed)", async () => {
    const res = await POST(makeRequest(validFreeForm({ provider: "fake" })));
    expect(res.status).toBe(403);
  });

  it("returns 403 on mismatched Origin", async () => {
    const res = await POST(makeRequest(validFreeForm(), "https://evil.example"));
    expect(res.status).toBe(403);
  });

  it("returns 400 when consent file is missing", async () => {
    const res = await POST(makeRequest(validFreeForm({ consent: null })));
    expect(res.status).toBe(400);
  });

  it("returns 400 on spoofed magic bytes (fake .wav or .pdf)", async () => {
    const fakeWav = new File([new TextEncoder().encode("MZ-not-a-wav")], "evil.wav", { type: "audio/wav" });
    const res1 = await POST(makeRequest(validFreeForm({ audio: fakeWav })));
    expect(res1.status).toBe(400);

    const fakePdf = new File([new TextEncoder().encode("not a pdf")], "fake.pdf", { type: "application/pdf" });
    const res2 = await POST(makeRequest(validFreeForm({ consent: fakePdf })));
    expect(res2.status).toBe(400);
    await expect(stat(path.join(tmpDir, "recorded-standup"))).rejects.toThrow();
  });

  it("returns 400 on path traversal filename in consent", async () => {
    const evilConsent = new File([makePdfBytes()], "../evil.pdf", { type: "application/pdf" });
    const res = await POST(makeRequest(validFreeForm({ consent: evilConsent })));
    expect(res.status).toBe(400);
  });

  it("returns 400 when consent file exceeds 10 MB limit", async () => {
    const oversized = new Uint8Array(new ArrayBuffer(10 * 1024 * 1024 + 1));
    oversized.set([0x25, 0x50, 0x44, 0x46, 0x2d], 0); // %PDF-
    const bigPdf = new File([oversized], "big-consent.pdf", { type: "application/pdf" });
    const res = await POST(makeRequest(validFreeForm({ consent: bigPdf })));
    expect(res.status).toBe(400);
    await expect(stat(path.join(tmpDir, "recorded-standup"))).rejects.toThrow();
  });

  it("returns 202 and writes source.wav + consent on happy path", async () => {
    process.env.NOIDI_ASR_FAKE = "1";
    const res = await POST(makeRequest(validFreeForm({ provider: "fake" })));
    expect(res.status).toBe(202);
    const body = await res.json();
    expect(body).toEqual({ ok: true, slug: "recorded-standup" });

    const wavStat = await stat(path.join(tmpDir, "recorded-standup/audio/source.wav"));
    expect(wavStat.isFile()).toBe(true);
    const consentStat = await stat(path.join(tmpDir, "recorded-standup/consent/consent.pdf"));
    expect(consentStat.isFile()).toBe(true);
    expect(startImportRunMock).toHaveBeenCalledTimes(1);
  });

  it("returns 400 when both audio and video are missing", async () => {
    const res = await POST(makeRequest(validFreeForm({ audio: null, video: null })));
    expect(res.status).toBe(400);
  });

  it("returns 403 for non-admin or disabled pipeline when uploading video", async () => {
    const video = new File([makeMp4Bytes()], "talk.mp4", { type: "video/mp4" });
    getCurrentUserMock.mockResolvedValueOnce({ id: "u2", email: "user@noidi.local", isAdmin: false });
    const res1 = await POST(makeRequest(validFreeForm({ audio: null, video })));
    expect(res1.status).toBe(403);

    pipelineEnabledMock.mockReturnValueOnce(false);
    const res2 = await POST(makeRequest(validFreeForm({ audio: null, video })));
    expect(res2.status).toBe(403);
  });

  it("returns 400 on spoofed video magic bytes or video exceeding 50 MB", async () => {
    const fakeMp4 = new File([new TextEncoder().encode("not-a-real-mp4")], "fake.mp4", { type: "video/mp4" });
    const res1 = await POST(makeRequest(validFreeForm({ audio: null, video: fakeMp4 })));
    expect(res1.status).toBe(400);

    const bigBuf = new Uint8Array(new ArrayBuffer(50 * 1024 * 1024 + 1));
    bigBuf.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70], 0);
    const bigMp4 = new File([bigBuf], "huge.mp4", { type: "video/mp4" });
    const res2 = await POST(makeRequest(validFreeForm({ audio: null, video: bigMp4 })));
    expect(res2.status).toBe(400);
  });

  it("returns 202 and writes source-video.mp4 when uploading video-only", async () => {
    process.env.NOIDI_ASR_FAKE = "1";
    const video = new File([makeMp4Bytes()], "speaker.mp4", { type: "video/mp4" });
    const res = await POST(makeRequest(validFreeForm({ audio: null, video, provider: "fake" })));
    expect(res.status).toBe(202);

    const videoPath = path.join(tmpDir, "recorded-standup/audio/source-video.mp4");
    expect((await stat(videoPath)).isFile()).toBe(true);
    await expect(stat(path.join(tmpDir, "recorded-standup/audio/source.wav"))).rejects.toThrow();
    expect(startImportRunMock).toHaveBeenCalledWith(
      tmpDir,
      "recorded-standup",
      { provider: "fake", hasScript: false, force: true },
      expect.arrayContaining(["--video", videoPath]),
    );
  });
});
