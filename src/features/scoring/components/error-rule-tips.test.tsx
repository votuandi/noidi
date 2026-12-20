import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { AssessmentResult, MatchedErrorRuleView } from "../../../lib/scoring/types";
import {
  ErrorRuleTips,
  createSingleAudioController,
  formatErrorRuleHeading,
  type AudioLike,
} from "./error-rule-tips";

function sampleRule(overrides: Partial<MatchedErrorRuleView> = {}): MatchedErrorRuleView {
  return {
    ruleId: "rule-missing-s",
    slug: "missing-final-s",
    titleVi: "Thiếu âm cuối /s/",
    explainVi: "Tiếng Việt không có âm gió /s/ ở cuối từ nên người học thường bỏ quên.",
    tipVi: "Khép nhẹ hai hàm răng, đẩy luồng hơi mảnh qua khe răng tạo tiếng xì nhẹ ở cuối từ.",
    minimalPairs: [
      {
        wordA: "work",
        ipaA: "/wɜːrk/",
        wordB: "works",
        ipaB: "/wɜːrks/",
        audioUrlA: "/media/lessons/error-rules/missing-final-s/pair0_a-0123456789.mp3",
        audioUrlB: "/media/lessons/error-rules/missing-final-s/pair0_b-abcdef0123.mp3",
      },
      {
        wordA: "report",
        ipaA: "/rɪˈpɔːrt/",
        wordB: "reports",
        ipaB: "/rɪˈpɔːrts/",
        audioUrlA: null,
        audioUrlB: null,
      },
    ],
    drills: [
      {
        id: "d1",
        text: "He works on the budget every Monday.",
        targetWord: "works",
        audioUrl: "/media/lessons/error-rules/missing-final-s/drill1-1122334455.mp3",
      },
      {
        id: "d2",
        text: "This client sends two reports each week.",
        targetWord: "reports",
        audioUrl: "/media/lessons/error-rules/missing-final-s/drill2-1122334456.mp3",
      },
      {
        id: "d3",
        text: "She tracks all sprint tasks before lunch.",
        targetWord: "tasks",
        audioUrl: null,
      },
    ],
    evidence: [
      { wordIndex: 1, word: "works", phoneme: "s", score: 18, position: "final" },
    ],
    lowestScore: 18,
    ...overrides,
  };
}

function makeFakeAudio(): AudioLike & {
  playCalls: string[];
  pauseCalls: number;
  emit: (event: "ended" | "error") => void;
} {
  const listeners: Record<"ended" | "error", Set<() => void>> = {
    ended: new Set(),
    error: new Set(),
  };
  const audio = {
    src: "",
    currentTime: 0,
    playCalls: [] as string[],
    pauseCalls: 0,
    play() {
      audio.playCalls.push(audio.src);
      return Promise.resolve();
    },
    pause() {
      audio.pauseCalls += 1;
    },
    addEventListener(type: "ended" | "error", listener: () => void) {
      listeners[type].add(listener);
    },
    removeEventListener(type: "ended" | "error", listener: () => void) {
      listeners[type].delete(listener);
    },
    emit(event: "ended" | "error") {
      for (const fn of [...listeners[event]]) {
        fn();
      }
    },
  };
  return audio;
}

describe("ErrorRuleTips", () => {
  it("không render gì khi rules rỗng", () => {
    const html = renderToStaticMarkup(
      <ErrorRuleTips
        rules={[]}
        threshold={{ good: 80, warn: 60 }}
        levelKey="default"
      />,
    );
    expect(html).toBe("");
  });

  it("formatErrorRuleHeading hạ chữ cái đầu tiếng Việt và giữ nguyên từ viết tắt", () => {
    expect(formatErrorRuleHeading("Thiếu âm cuối /s/", "works")).toEqual({
      prefix: "Lỗi: thiếu âm cuối /s/",
      word: "works",
    });
    expect(formatErrorRuleHeading("IPA trọng âm", null)).toEqual({
      prefix: "Lỗi: IPA trọng âm",
      word: null,
    });
  });

  it("hiển thị thẻ đóng đúng định dạng 'Lỗi: thiếu âm cuối /s/ trong works'", () => {
    const html = renderToStaticMarkup(
      <ErrorRuleTips
        rules={[sampleRule()]}
        threshold={{ good: 80, warn: 60 }}
        levelKey="default"
      />,
    );

    expect(html).toContain("Mẹo sửa lỗi cho câu này");
    expect(html).toContain("Lỗi: thiếu âm cuối /s/");
    expect(html).toContain("trong");
    expect(html).toContain('<em lang="en" class="font-bold italic">works</em>');
    expect(html).toContain('aria-expanded="false"');
    // Ở trạng thái đóng chưa hiện phần giải thích chi tiết
    expect(html).not.toContain("Cách đặt lưỡi và môi");
  });

  it("khi mở thẻ hiện đầy đủ giải thích, mẹo khẩu hình, cặp từ tối thiểu, 3 câu luyện, fallback thiếu audio và nút quay lại", () => {
    const rule = sampleRule();
    const html = renderToStaticMarkup(
      <ErrorRuleTips
        rules={[rule]}
        threshold={{ good: 80, warn: 60 }}
        levelKey="A2"
        onRetrySentence={() => undefined}
        initialOpenRuleId={rule.ruleId}
      />,
    );

    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("Giải thích");
    expect(html).toContain(rule.explainVi);
    expect(html).toContain("Cách đặt lưỡi và môi");
    expect(html).toContain(rule.tipVi);
    expect(html).toContain("Nghe cặp từ tối thiểu");
    expect(html).toContain("work");
    expect(html).toContain("works");
    expect(html).toContain("Nghe cả cặp");
    expect(html).toContain("Luyện 3 câu ngắn");
    expect(html).toContain("Đã luyện 0/3 câu");
    expect(html).toContain("Nghe mẫu");
    expect(html).toContain("Chưa có audio mẫu");
    expect(html).toContain("Quay lại câu ban đầu và thử lại");
  });

  it("hiển thị kết quả chấm câu luyện (điểm, Đạt, chip từ, cập nhật 1/3) và lỗi chấm thân thiện", () => {
    const rule = sampleRule();
    const drillResult: AssessmentResult = {
      provider: "fake",
      referenceText: rule.drills[0]!.text,
      locale: "en-US",
      overall: 88,
      accuracy: 90,
      fluency: 86,
      completeness: 100,
      prosody: 85,
      latencyMs: 120,
      audioSeconds: 2,
      words: [
        { index: 0, word: "He", score: 94, errorType: "none", startMs: 0, endMs: 200, phonemes: [] },
        { index: 1, word: "works", score: 86, errorType: "none", startMs: 220, endMs: 600, phonemes: [] },
      ],
    };

    const html = renderToStaticMarkup(
      <ErrorRuleTips
        rules={[rule]}
        threshold={{ good: 80, warn: 60 }}
        levelKey="default"
        initialOpenRuleId={rule.ruleId}
        initialDrillStates={{
          [`${rule.ruleId}:drill:d1`]: { status: "done", result: drillResult },
          [`${rule.ruleId}:drill:d2`]: {
            status: "error",
            error: "Không thể chấm câu luyện lúc này. Vui lòng thử lại.",
          },
        }}
      />,
    );

    expect(html).toContain("Đã luyện 1/3 câu");
    expect(html).toContain("88/100");
    expect(html).toContain("Đạt");
    expect(html).toContain("Thử lại");
    expect(html).toContain('role="alert"');
    expect(html).toContain("Không thể chấm câu luyện lúc này. Vui lòng thử lại.");
  });

  it("createSingleAudioController chỉ phát 1 audio tại một thời điểm và phát nối tiếp cặp A → B", () => {
    const fakeAudio = makeFakeAudio();
    const ctrl = createSingleAudioController(() => fakeAudio);
    const finishFirst = vi.fn();
    const finishPair = vi.fn();

    ctrl.playSingle("a", "/a.mp3", finishFirst);
    expect(ctrl.getActiveKey()).toBe("a");
    expect(fakeAudio.playCalls).toEqual(["/a.mp3"]);

    // Phát cặp nối tiếp → phải dừng audio cũ trước khi phát mới
    ctrl.playSequence("pair", ["/pair-a.mp3", "/pair-b.mp3"], finishPair);
    expect(fakeAudio.pauseCalls).toBeGreaterThanOrEqual(1);
    expect(ctrl.getActiveKey()).toBe("pair");
    expect(fakeAudio.playCalls).toEqual(["/a.mp3", "/pair-a.mp3"]);

    // Kết thúc từ A → tự phát từ B
    fakeAudio.emit("ended");
    expect(ctrl.getActiveKey()).toBe("pair");
    expect(fakeAudio.playCalls).toEqual(["/a.mp3", "/pair-a.mp3", "/pair-b.mp3"]);
    expect(finishPair).not.toHaveBeenCalled();

    // Kết thúc từ B → hoàn tất
    fakeAudio.emit("ended");
    expect(ctrl.getActiveKey()).toBeNull();
    expect(finishPair).toHaveBeenCalledTimes(1);

    // stop() dừng audio đang phát
    ctrl.playSingle("d1", "/d1.mp3");
    expect(ctrl.getActiveKey()).toBe("d1");
    ctrl.stop();
    expect(ctrl.getActiveKey()).toBeNull();
  });
});
