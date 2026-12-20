import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ErrorRuleDraftInput, VnErrorRuleRecord } from "../../../lib/scoring/error-rules";

const {
  requireAdminMock,
  revalidatePathMock,
  listAdminErrorRulesMock,
  getAdminErrorRuleByIdMock,
  createAdminErrorRuleMock,
  updateAdminErrorRuleMock,
  setAdminErrorRuleStatusMock,
  deleteAdminErrorRuleMock,
} = vi.hoisted(() => ({
  requireAdminMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  listAdminErrorRulesMock: vi.fn(),
  getAdminErrorRuleByIdMock: vi.fn(),
  createAdminErrorRuleMock: vi.fn(),
  updateAdminErrorRuleMock: vi.fn(),
  setAdminErrorRuleStatusMock: vi.fn(),
  deleteAdminErrorRuleMock: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("../../../lib/auth/session", () => ({
  requireAdmin: requireAdminMock,
}));

vi.mock("../../../features/admin/error-rules", () => ({
  listAdminErrorRules: listAdminErrorRulesMock,
  getAdminErrorRuleById: getAdminErrorRuleByIdMock,
  createAdminErrorRule: createAdminErrorRuleMock,
  updateAdminErrorRule: updateAdminErrorRuleMock,
  setAdminErrorRuleStatus: setAdminErrorRuleStatusMock,
  deleteAdminErrorRule: deleteAdminErrorRuleMock,
}));

import {
  deleteErrorRuleAction,
  saveErrorRuleAction,
  setErrorRuleStatusAction,
} from "./actions";

const RULE_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "22222222-2222-4222-8222-222222222222";

function makeDraft(overrides: Partial<ErrorRuleDraftInput> = {}): ErrorRuleDraftInput {
  return {
    slug: "missing-final-s",
    priority: 10,
    match: {
      phonemes: ["s"],
      position: "final",
      errorType: "missing_sound",
      maxScore: 60,
    },
    titleVi: "Thiếu âm cuối /s/",
    explainVi: "Bạn hay bỏ quên âm cuối /s/. Giữ rõ /s/ giúp phân biệt số ít và số nhiều.",
    tipVi: "Khép răng nhẹ và xì hơi ngắn ở cuối từ, không rung cổ họng.",
    minimalPairs: [
      { wordA: "work", wordB: "works", audioPathA: null, audioPathB: null },
    ],
    drills: [
      { id: "d1", text: "He works on Tuesday.", audioPath: "error-rules/missing-final-s/d1.mp3" },
      { id: "d2", text: "She sends weekly reports.", audioPath: "error-rules/missing-final-s/d2.mp3" },
      { id: "d3", text: "This tool tracks tasks.", audioPath: "error-rules/missing-final-s/d3.mp3" },
    ],
    ...overrides,
  };
}

function makeRecord(overrides: Partial<VnErrorRuleRecord> = {}): VnErrorRuleRecord {
  const d = makeDraft();
  return {
    id: RULE_ID,
    slug: d.slug,
    status: "draft",
    priority: 10,
    match: d.match as VnErrorRuleRecord["match"],
    titleVi: d.titleVi,
    explainVi: d.explainVi,
    tipVi: d.tipVi,
    minimalPairs: d.minimalPairs,
    drills: d.drills,
    matches7d: 0,
    approvedAt: null,
    approvedByEmail: null,
    updatedAt: "2026-12-19T00:00:00Z",
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  requireAdminMock.mockResolvedValue({
    id: "admin-1",
    email: "admin@test.local",
    isAdmin: true,
  });
});

describe("error-rules server actions", () => {
  it("chặn khi requireAdmin từ chối quyền", async () => {
    requireAdminMock.mockRejectedValueOnce(new Error("FORBIDDEN"));
    await expect(saveErrorRuleAction(makeDraft())).rejects.toThrow("FORBIDDEN");
  });

  it("trả lỗi validation khi giải thích > 2 câu hoặc thiếu câu luyện", async () => {
    const res = await saveErrorRuleAction(
      makeDraft({ explainVi: "Câu một đủ dài. Câu hai đủ dài. Câu ba bị vượt." }),
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.fieldErrors?.explainVi).toBeDefined();
    }
    expect(createAdminErrorRuleMock).not.toHaveBeenCalled();
  });

  it("lưu luật mới và trả về cảnh báo trùng điều kiện khớp", async () => {
    const existing = makeRecord({ id: OTHER_ID, titleVi: "Luật /s/ cuối cũ", status: "approved" });
    const created = makeRecord({ id: RULE_ID });
    listAdminErrorRulesMock.mockResolvedValueOnce([existing]);
    createAdminErrorRuleMock.mockResolvedValueOnce(created);

    const res = await saveErrorRuleAction(makeDraft());
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.rule.id).toBe(RULE_ID);
      expect(res.overlaps).toHaveLength(1);
      expect(res.overlaps[0]?.ruleId).toBe(OTHER_ID);
    }
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/error-rules");
  });

  it("báo lỗi rõ ràng khi trùng slug (23505)", async () => {
    listAdminErrorRulesMock.mockResolvedValueOnce([]);
    createAdminErrorRuleMock.mockRejectedValueOnce({ code: "23505" });

    const res = await saveErrorRuleAction(makeDraft());
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.fieldErrors?.slug).toBeDefined();
    }
  });

  it("chặn duyệt luật khi thiếu audio câu luyện và cho duyệt khi đủ 3 audio", async () => {
    const missingAudio = makeRecord({
      drills: [
        { id: "d1", text: "He works late.", audioPath: "error-rules/x/d1.mp3" },
        { id: "d2", text: "She tracks tasks.", audioPath: null },
        { id: "d3", text: "This takes time.", audioPath: "error-rules/x/d3.mp3" },
      ],
    });
    getAdminErrorRuleByIdMock.mockResolvedValueOnce(missingAudio);

    const blocked = await setErrorRuleStatusAction({ id: RULE_ID, status: "approved" });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.message).toContain("3 câu luyện");
    }
    expect(setAdminErrorRuleStatusMock).not.toHaveBeenCalled();

    const fullAudio = makeRecord();
    const approved = makeRecord({ status: "approved" });
    getAdminErrorRuleByIdMock.mockResolvedValueOnce(fullAudio);
    setAdminErrorRuleStatusMock.mockResolvedValueOnce(approved);

    const ok = await setErrorRuleStatusAction({ id: RULE_ID, status: "approved" });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.rule.status).toBe("approved");
    }
  });

  it("xóa luật thành công và báo lỗi khi không tìm thấy", async () => {
    deleteAdminErrorRuleMock.mockResolvedValueOnce(false);
    const missing = await deleteErrorRuleAction({ id: RULE_ID });
    expect(missing.ok).toBe(false);

    deleteAdminErrorRuleMock.mockResolvedValueOnce(true);
    const ok = await deleteErrorRuleAction({ id: RULE_ID });
    expect(ok).toEqual({ ok: true, id: RULE_ID });
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/error-rules");
  });
});
