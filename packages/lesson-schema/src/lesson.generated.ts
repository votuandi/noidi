/* Sinh tự động từ lesson.schema.json bằng `npm run schema:generate`. Không sửa tay. */

export type Slug = string;
export type Cefr = "A2" | "B1" | "B2";
export type PositiveMs = number;
/**
 * original-tts: kịch bản tự viết + TTS · original-recorded: thu âm người thật · public-domain · cc-licensed
 */
export type Source = "original-tts" | "original-recorded" | "public-domain" | "cc-licensed";
/**
 * owned: của mình · consent: có văn bản đồng ý dùng thương mại · contract: hợp đồng lồng tiếng · public-domain · cc-by · cc-by-sa
 */
export type License = "owned" | "consent" | "contract" | "public-domain" | "cc-by" | "cc-by-sa";
export type NonEmptyText = string;
export type SegmentId = string;
export type Ms = number;
/**
 * Giải thích ngắn bằng tiếng Việt
 */
export type NonEmptyText1 = string;

/**
 * Gói bài học NóiĐi (lesson.json). Thời gian là số nguyên mili giây. Schema chỉ kiểm tra cấu trúc; luật kiểm tra chéo nội dung nằm ở pipeline. Trường: attribution: Ghi công tác giả, bắt buộc về mặt nội dung khi license là cc-by hoặc cc-by-sa.
 */
export interface Lesson {
  id: Slug;
  /**
   * Tiêu đề tiếng Việt
   */
  title: string;
  /**
   * Tình huống tiếng Việt hiện trên thẻ Thư viện
   */
  situation?: string;
  topic: Slug;
  cefr: Cefr;
  /**
   * Giọng chính, ví dụ en-US, en-GB, en-IN, en-SG
   */
  accent: string;
  durationMs: PositiveMs;
  /**
   * Tốc độ nói, từ/phút
   */
  wpm: number;
  source: Source;
  license: License;
  attribution?: NonEmptyText;
  media: Media;
  /**
   * 1–2 điểm phát âm trọng tâm, ví dụ final-s, linking-cv
   *
   * @minItems 1
   * @maxItems 2
   */
  focus: [Slug] | [Slug, Slug];
  /**
   * @minItems 1
   */
  segments: [Segment, ...Segment[]];
  /**
   * @minItems 6
   * @maxItems 10
   */
  vocab:
    | [VocabItem, VocabItem, VocabItem, VocabItem, VocabItem, VocabItem]
    | [VocabItem, VocabItem, VocabItem, VocabItem, VocabItem, VocabItem, VocabItem]
    | [VocabItem, VocabItem, VocabItem, VocabItem, VocabItem, VocabItem, VocabItem, VocabItem]
    | [VocabItem, VocabItem, VocabItem, VocabItem, VocabItem, VocabItem, VocabItem, VocabItem, VocabItem]
    | [VocabItem, VocabItem, VocabItem, VocabItem, VocabItem, VocabItem, VocabItem, VocabItem, VocabItem, VocabItem];
  tests: Tests;
  /**
   * Tên người nói theo id của segment; thiếu thì hiện 'Người nói A'
   *
   * @minItems 1
   * @maxItems 6
   */
  speakers?:
    | [Speaker]
    | [Speaker, Speaker]
    | [Speaker, Speaker, Speaker]
    | [Speaker, Speaker, Speaker, Speaker]
    | [Speaker, Speaker, Speaker, Speaker, Speaker]
    | [Speaker, Speaker, Speaker, Speaker, Speaker, Speaker];
  /**
   * Ranh giới đoạn shadow 15–30 giây do admin chỉnh theo câu; bỏ trống thì tự chia.
   *
   * @minItems 1
   */
  shadowPassages?: [[SegmentId, ...SegmentId[]], ...[SegmentId, ...SegmentId[]][]];
}
export interface Media {
  /**
   * Tên file audio trong thư mục bài
   */
  audio: string;
  /**
   * Tên file video, null nếu không có
   */
  video: string | null;
}
/**
 * Trường: vi: Bản dịch tiếng Việt.
 */
export interface Segment {
  id: SegmentId;
  speaker: string;
  startMs: Ms;
  endMs: Ms;
  text: NonEmptyText;
  vi: NonEmptyText;
  /**
   * @minItems 1
   */
  words: [Word, ...Word[]];
  /**
   * Câu shadowing trọng tâm
   */
  shadow: boolean;
}
/**
 * Trường: t: Từ như trong câu; s: Thời điểm bắt đầu; e: Thời điểm kết thúc; ipa: IPA, có dấu trọng âm.
 */
export interface Word {
  t: NonEmptyText;
  s: Ms;
  e: Ms;
  ipa: NonEmptyText;
  /**
   * Từ chức năng đọc dạng yếu
   */
  weak?: boolean;
  /**
   * Nối âm với từ kế tiếp
   */
  linkNext?: boolean;
}
/**
 * Trường: segmentId: Câu ví dụ trong bài; startMs: Đoạn audio của từ trong bài.
 */
export interface VocabItem {
  term: NonEmptyText;
  ipa: NonEmptyText;
  vi: NonEmptyText;
  segmentId: SegmentId;
  startMs: Ms;
  endMs: Ms;
}
export interface Tests {
  /**
   * @minItems 3
   * @maxItems 5
   */
  mcq: [Mcq, Mcq, Mcq] | [Mcq, Mcq, Mcq, Mcq] | [Mcq, Mcq, Mcq, Mcq, Mcq];
  /**
   * @minItems 6
   * @maxItems 10
   */
  gaps:
    | [Gap, Gap, Gap, Gap, Gap, Gap]
    | [Gap, Gap, Gap, Gap, Gap, Gap, Gap]
    | [Gap, Gap, Gap, Gap, Gap, Gap, Gap, Gap]
    | [Gap, Gap, Gap, Gap, Gap, Gap, Gap, Gap, Gap]
    | [Gap, Gap, Gap, Gap, Gap, Gap, Gap, Gap, Gap, Gap];
  /**
   * @minItems 3
   * @maxItems 5
   */
  dictation:
    | [Dictation, Dictation, Dictation]
    | [Dictation, Dictation, Dictation, Dictation]
    | [Dictation, Dictation, Dictation, Dictation, Dictation];
  summary: Summary;
  /**
   * Thứ tự câu shadowing trọng tâm
   *
   * @minItems 1
   * @maxItems 20
   */
  shadow?:
    | [SegmentId]
    | [SegmentId, SegmentId]
    | [SegmentId, SegmentId, SegmentId]
    | [SegmentId, SegmentId, SegmentId, SegmentId]
    | [SegmentId, SegmentId, SegmentId, SegmentId, SegmentId]
    | [SegmentId, SegmentId, SegmentId, SegmentId, SegmentId, SegmentId]
    | [SegmentId, SegmentId, SegmentId, SegmentId, SegmentId, SegmentId, SegmentId]
    | [SegmentId, SegmentId, SegmentId, SegmentId, SegmentId, SegmentId, SegmentId, SegmentId]
    | [SegmentId, SegmentId, SegmentId, SegmentId, SegmentId, SegmentId, SegmentId, SegmentId, SegmentId]
    | [SegmentId, SegmentId, SegmentId, SegmentId, SegmentId, SegmentId, SegmentId, SegmentId, SegmentId, SegmentId]
    | [
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId
      ]
    | [
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId
      ]
    | [
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId
      ]
    | [
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId
      ]
    | [
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId
      ]
    | [
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId
      ]
    | [
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId
      ]
    | [
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId
      ]
    | [
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId
      ]
    | [
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId,
        SegmentId
      ];
}
/**
 * Trường: segmentId: Câu chứng minh đáp án; startMs: Mốc phát lại đoạn chứa đáp án.
 */
export interface Mcq {
  id: string;
  kind: "main-idea" | "detail" | "inference";
  question: NonEmptyText;
  /**
   * @minItems 4
   * @maxItems 4
   */
  options: [NonEmptyText, NonEmptyText, NonEmptyText, NonEmptyText];
  /**
   * Chỉ số phương án đúng
   */
  answer: number;
  segmentId: SegmentId;
  startMs: Ms;
  endMs: Ms;
  explanation?: NonEmptyText1;
}
export interface Gap {
  id: string;
  segmentId: SegmentId;
  /**
   * Chỉ số từ đầu tiên trong words của câu
   */
  wordStart: number;
  wordCount: number;
  /**
   * Các đáp án chấp nhận được
   *
   * @minItems 1
   */
  answers: [NonEmptyText, ...NonEmptyText[]];
  kind: "final-s" | "final-ed" | "weak-form" | "linking" | "number" | "proper-noun";
}
export interface Dictation {
  id: string;
  segmentId: SegmentId;
}
/**
 * Trường: prompt: Đề bài tiếng Việt; sample: Bài mẫu 40–60 từ.
 */
export interface Summary {
  prompt: NonEmptyText;
  /**
   * Ngôn ngữ người học viết: A2 là vi, B1 trở lên là en
   */
  lang: "vi" | "en";
  /**
   * @minItems 3
   * @maxItems 5
   */
  keyPoints:
    | [KeyPoint, KeyPoint, KeyPoint]
    | [KeyPoint, KeyPoint, KeyPoint, KeyPoint]
    | [KeyPoint, KeyPoint, KeyPoint, KeyPoint, KeyPoint];
  sample: NonEmptyText;
}
export interface KeyPoint {
  text: NonEmptyText;
  weight: number;
}
export interface Speaker {
  id: string;
  name: string;
}
