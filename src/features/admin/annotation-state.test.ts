import { expect, it } from "vitest";
import { annotatedVocab, annotatedSegments, annotationState, parseAnnotations, transcriptHash, manualCount, reviewWords, usableForPreview } from "./annotation-state";
const lines = [{ id: "s1", speaker: "A", text: "Hi", startMs: 0, endMs: 90, words: [{ t: "Hi", s: 0, e: 90 }] }];
const raw = { transcriptSha256: transcriptHash(lines), generator: { provider: "fake", model: "fake", effort: "medium", createdAt: "now", inputTokens: 0, outputTokens: 0 },
  segments: [{ id: "s1", vi: "Chào", viManual: true, words: [{ t: "Hi", ipa: "ˈhaɪ", ipaSource: "llm", weak: false, linkNext: false, manual: [] }] }], vocab: [], vocabManual: false, status: "draft" };
it("kiểm chặt dữ liệu và nhận biết transcript cũ", () => {
  expect(transcriptHash(lines)).toBe("f2370731b291920a3ddccb7fb1424119c0857a69ec419cda38f1fd6a738ff705");
  const view = parseAnnotations(raw)!;
  expect(view).not.toBeNull();
  expect(parseAnnotations({ ...raw, generator: {} })).toBeNull();
  expect(parseAnnotations({ ...raw, vocab: [{ term: "Hi", vi: "Chào", ipa: "hi", segmentId: "s1", startMs: -1, endMs: 2 }] })).toBeNull();
  expect(annotationState(raw, view, lines)).toBe("draft");
  expect(annotationState(raw, view, [{ ...lines[0], text: "Hello" }])).toBe("stale");
  expect(annotationState(raw, view, [])).toBe("stale");
  expect(manualCount(view)).toBe(1); expect(reviewWords(view)).toHaveLength(1);
  expect(annotatedSegments(lines, [], view)[0]).toMatchObject({ vi: "Chào", words: [{ stress: true }] });
});

it("phân biệt chú thích cũ khi số câu/từ đổi với file hỏng cùng hash", () => {
  const view = parseAnnotations(raw)!;
  const addedWord = [{ ...lines[0], text: "Hi Minh", words: [...lines[0].words, { t: "Minh", s: 90, e: 180 }] }];
  const addedLine = [...lines, { ...lines[0], id: "s2" }];
  for (const changed of [addedWord, addedLine, []]) {
    expect(annotationState(raw, view, changed)).toBe("stale");
    const mismatched = { ...raw, transcriptSha256: transcriptHash(changed) };
    expect(annotationState(mismatched, parseAnnotations(mismatched), changed)).toBe("invalid");
  }
  expect(annotationState(raw, null, addedWord)).toBe("invalid");
});

it("preview không trộn chú thích cũ, hỏng hoặc thiếu", () => {
  expect(["draft", "approved", "modified"].every((state) => usableForPreview(state as never))).toBe(true);
  expect(["stale", "invalid", "missing"].some((state) => usableForPreview(state as never))).toBe(false);
});

it("preview giữ nghĩa từ mới và chỉ giữ khoảng thời gian hợp lệ", () => {
  const view = parseAnnotations(raw)!;
  const vocab = { term: "Hi", ipa: "haɪ", vi: "Xin chào mới", segmentId: "s1", startMs: 0, endMs: 90 };
  view.vocab = [vocab, { ...vocab, startMs: null, endMs: null }, { ...vocab, startMs: 100 }, { ...vocab, endMs: 0 }, { ...vocab, endMs: Infinity }];
  expect(annotatedVocab(view)).toEqual([vocab, ...Array.from({ length: 4 }, () => ({ ...vocab, startMs: null, endMs: null }))]);
});
