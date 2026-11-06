import { expect, it } from "vitest";
import { adminCopy } from "../../content/admin";
import { CHECKLIST_KEYS, LICENSES, formatDurationMs, parseGroup, parseStatusFilter, parseTranscript, publishBlockers, reviewErrorMessage, type ReviewItems } from "./review";

const review = Object.fromEntries(CHECKLIST_KEYS.map((key) => [key, true])) as ReviewItems;
const ready = { review, source: "original-tts", license: "owned", hasContent: true };

it("chỉ xuất bản khi có đủ dữ liệu đã lưu", () => {
  expect(publishBlockers(ready)).toEqual([]);
  expect(publishBlockers({ ...ready, hasContent: false })).toEqual([adminCopy.review.blockers.content]);
  for (const key of CHECKLIST_KEYS) {
    expect(publishBlockers({ ...ready, review: { ...review, [key]: false } })).toEqual([adminCopy.review.blockers.checklist(1)]);
  }
  expect(publishBlockers({ ...ready, review: null, source: null, license: null, hasContent: false })).toEqual([
    adminCopy.review.blockers.content, adminCopy.review.blockers.checklist(6), adminCopy.review.blockers.source, adminCopy.review.blockers.license,
  ]);
  expect(publishBlockers({ ...ready, source: null })).toEqual([adminCopy.review.blockers.source]);
  expect(publishBlockers({ ...ready, license: null })).toEqual([adminCopy.review.blockers.license]);
  for (const license of LICENSES.slice(0, 6)) expect(publishBlockers({ ...ready, license })).toEqual([]);
  for (const license of LICENSES.slice(6)) expect(publishBlockers({ ...ready, license })).toEqual([adminCopy.review.blockers.noncommercial(adminCopy.review.licenses[license])]);
  expect(publishBlockers({ ...ready, license: "cc-by-nc" })[0]).toContain("CC BY-NC");
});

it("ánh xạ lỗi RPC và không lộ lỗi lạ", () => {
  for (const message of ["not_found", "stale_version", "invalid_transition", "missing_content", "checklist_incomplete", "missing_source", "missing_license", "noncommercial_license"] as const) {
    expect(reviewErrorMessage({ code: "P0001", message })).toBe(adminCopy.review.errors[message]);
  }
  expect(reviewErrorMessage({ code: "P0001", message: "invalid_items" })).toBe(adminCopy.review.errors.invalid);
  expect(reviewErrorMessage({ code: "42501" })).toBe(adminCopy.review.errors.forbidden);
  expect(reviewErrorMessage({ code: "23514" })).toBe(adminCopy.review.errors.check);
  for (const error of [null, { code: "other", message: "stale_version" }, { code: "P0001", message: "other" }]) expect(reviewErrorMessage(error)).toBe(adminCopy.review.errors.unknown);
});

it("đọc transcript seed và bỏ các trường không dùng", () => {
  expect(parseTranscript({ segments: [{ id: "s1", speaker: "A", text: "Sorry, could you say that again?", vi: "Xin lỗi, anh nói lại được không?", start_ms: 0 }] })).toEqual([
    { id: "s1", speaker: "A", text: "Sorry, could you say that again?", vi: "Xin lỗi, anh nói lại được không?" },
  ]);
  expect(parseTranscript({ segments: [{ id: "s1", speaker: "A", text: "Hello", vi: 1 }] })?.[0].vi).toBe("");
  expect(parseTranscript({ segments: [] })).toEqual([]);
  for (const payload of [null, {}, { segments: {} }, { segments: [null] }, { segments: [{ id: 1, speaker: "A", text: "Hi" }] }, { segments: [{ id: "s1", text: "Hi" }] }]) expect(parseTranscript(payload)).toBeNull();
});

it("lọc tham số và định dạng thời lượng", () => {
  for (const status of ["draft", "published", "archived"]) expect(parseStatusFilter(status)).toBe(status);
  for (const value of ["x", undefined, ["draft"]]) expect(parseStatusFilter(value)).toBeNull();
  expect(parseGroup("system")).toBe("system");
  for (const value of [undefined, "x", ["system"]]) expect(parseGroup(value)).toBe("production");
  expect(formatDurationMs(28032)).toBe("0:28");
  expect(formatDurationMs(74200)).toBe("1:14");
  expect(formatDurationMs(0)).toBe("0:00");
});
