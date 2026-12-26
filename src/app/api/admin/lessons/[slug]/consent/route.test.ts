import { mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentUserMock, pipelineEnabledMock, contentRootMock } = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
  pipelineEnabledMock: vi.fn(),
  contentRootMock: vi.fn(),
}));

vi.mock("../../../../../../lib/auth/session", () => ({
  getCurrentUser: getCurrentUserMock,
}));
vi.mock("../../../../../../features/admin/pipeline/flag", () => ({
  pipelineEnabled: pipelineEnabledMock,
}));
vi.mock("../../../../../../features/admin/pipeline/run", () => ({
  contentRoot: contentRootMock,
}));

import { POST } from "./route";

const ORIGIN = "http://localhost:8050";

function makePngBytes(): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(10));
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  return bytes;
}

function makeRequest(slug: string, form: FormData, origin = ORIGIN): Request {
  return new Request(`${ORIGIN}/api/admin/lessons/${slug}/consent`, {
    method: "POST",
    headers: { origin },
    body: form,
  });
}

describe("POST /api/admin/lessons/[slug]/consent", () => {
  let tmpDir: string;
  const origAppUrl = process.env.APP_URL;

  beforeEach(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "noidi-consent-route-"));
    process.env.APP_URL = ORIGIN;
    await mkdir(path.join(tmpDir, "recorded-lesson"), { recursive: true });
    getCurrentUserMock.mockResolvedValue({ id: "u1", email: "admin@noidi.local", isAdmin: true });
    pipelineEnabledMock.mockReturnValue(true);
    contentRootMock.mockReturnValue(tmpDir);
  });

  afterEach(async () => {
    if (origAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = origAppUrl;
    await rm(tmpDir, { recursive: true, force: true });
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated and 403 for non-admin", async () => {
    const form = new FormData();
    form.append("speakerName", "Lan");
    form.append("consent", new File([makePngBytes()], "signed.png", { type: "image/png" }));

    getCurrentUserMock.mockResolvedValueOnce(null);
    const r1 = await POST(makeRequest("recorded-lesson", form), { params: Promise.resolve({ slug: "recorded-lesson" }) });
    expect(r1.status).toBe(401);

    getCurrentUserMock.mockResolvedValueOnce({ id: "u2", email: "u@e.co", isAdmin: false });
    const r2 = await POST(makeRequest("recorded-lesson", form), { params: Promise.resolve({ slug: "recorded-lesson" }) });
    expect(r2.status).toBe(403);
  });

  it("returns 404 when lesson folder does not exist", async () => {
    const form = new FormData();
    form.append("speakerName", "Lan");
    form.append("consent", new File([makePngBytes()], "signed.png", { type: "image/png" }));
    const res = await POST(makeRequest("missing-lesson", form), { params: Promise.resolve({ slug: "missing-lesson" }) });
    expect(res.status).toBe(404);
  });

  it("returns 400 on spoofed magic bytes", async () => {
    const form = new FormData();
    form.append("speakerName", "Lan");
    form.append("consent", new File([new TextEncoder().encode("plain text")], "fake.png", { type: "image/png" }));
    const res = await POST(makeRequest("recorded-lesson", form), { params: Promise.resolve({ slug: "recorded-lesson" }) });
    expect(res.status).toBe(400);
  });

  it("saves consent file and metadata on 200 happy path", async () => {
    const form = new FormData();
    form.append("speakerName", "Minh Tran");
    form.append("consent", new File([makePngBytes()], "signed.png", { type: "image/png" }));
    const res = await POST(makeRequest("recorded-lesson", form), { params: Promise.resolve({ slug: "recorded-lesson" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.consent.fileName).toBe("consent.png");
    expect(body.consent.speakerName).toBe("Minh Tran");
    const saved = await stat(path.join(tmpDir, "recorded-lesson/consent/consent.png"));
    expect(saved.isFile()).toBe(true);
  });
});
