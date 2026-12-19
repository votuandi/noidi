import type { PlayerWord } from "../player/controls";
import type { QueueSource, QueuedSentence } from "./queue";

export const CHUNK_WORD_THRESHOLD = 12;

export interface PracticeItem {
  key: string;
  segmentId: string;
  speakerLabel: string;
  source: QueueSource;
  kind: "chunk" | "full";
  chunkIndex: number;
  chunkTotal: number;
  text: string;
  vi: string | null;
  startMs: number;
  endMs: number;
  wordCount: number;
  words?: PlayerWord[];
}

const MIN_CHUNK_WORDS = 4;
const TARGET_CHUNK_WORDS = 8;
const PUNCTUATION_END = /[,;:—–?!.]$/;
const CLAUSE_STARTERS = new Set([
  "and",
  "but",
  "or",
  "so",
  "because",
  "when",
  "while",
  "if",
  "that",
  "which",
  "before",
  "after",
  "until",
  "since",
  "although",
  "though",
  "however",
]);

function normalizeToken(word: string): string {
  return word.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, "");
}

function chooseSplitIndex(
  words: readonly { t: string; s: number; e: number }[],
  start: number,
  remainingChunks: number,
): number {
  const total = words.length;
  const minEnd = start + MIN_CHUNK_WORDS;
  const maxEnd = total - (remainingChunks - 1) * MIN_CHUNK_WORDS;
  if (minEnd >= maxEnd) return minEnd;

  const ideal = Math.round(start + (total - start) / remainingChunks);
  const clampedIdeal = Math.max(minEnd, Math.min(maxEnd, ideal));

  // 1) Dấu câu ở cuối từ trước điểm cắt
  let bestPunct = -1;
  let bestPunctDist = Infinity;
  for (let cut = minEnd; cut <= maxEnd; cut++) {
    if (PUNCTUATION_END.test(words[cut - 1].t)) {
      const dist = Math.abs(cut - clampedIdeal);
      if (dist < bestPunctDist) {
        bestPunctDist = dist;
        bestPunct = cut;
      }
    }
  }
  if (bestPunct !== -1) return bestPunct;

  // 2) Từ kế tiếp là liên từ / mở đầu mệnh đề
  let bestClause = -1;
  let bestClauseDist = Infinity;
  for (let cut = minEnd; cut <= maxEnd; cut++) {
    const nextToken = normalizeToken(words[cut].t);
    if (CLAUSE_STARTERS.has(nextToken)) {
      const dist = Math.abs(cut - clampedIdeal);
      if (dist < bestClauseDist) {
        bestClauseDist = dist;
        bestClause = cut;
      }
    }
  }
  if (bestClause !== -1) return bestClause;

  // 3) Khoảng nghỉ lớn nhất giữa words[cut - 1].e và words[cut].s
  let bestPause = -1;
  let maxGapMs = 0;
  let bestPauseDist = Infinity;
  for (let cut = minEnd; cut <= maxEnd; cut++) {
    const gapMs = words[cut].s - words[cut - 1].e;
    const dist = Math.abs(cut - clampedIdeal);
    if (gapMs > maxGapMs || (gapMs === maxGapMs && gapMs > 0 && dist < bestPauseDist)) {
      maxGapMs = gapMs;
      bestPause = cut;
      bestPauseDist = dist;
    }
  }
  if (bestPause !== -1 && maxGapMs > 0) return bestPause;

  // 4) Điểm chia đều
  return clampedIdeal;
}

/**
 * Chia câu dài (> 12 từ) thành các cụm ý (tối thiểu 4 từ/cụm) kèm 1 bước ghép cả câu.
 * Câu <= 12 từ giữ nguyên 1 mục full.
 */
export function splitIntoChunks(item: QueuedSentence): PracticeItem[] {
  const { segment, source } = item;
  const { words } = segment;

  if (words.length <= CHUNK_WORD_THRESHOLD) {
    return [
      {
        key: `${segment.id}-full`,
        segmentId: segment.id,
        speakerLabel: segment.speakerLabel,
        source,
        kind: "full",
        chunkIndex: 0,
        chunkTotal: 1,
        text: segment.text,
        vi: segment.vi,
        startMs: segment.startMs,
        endMs: segment.endMs,
        wordCount: words.length,
        words,
      },
    ];
  }

  const maxFeasibleChunks = Math.max(2, Math.floor(words.length / MIN_CHUNK_WORDS));
  const chunkCount = Math.min(Math.ceil(words.length / TARGET_CHUNK_WORDS), maxFeasibleChunks);

  const ranges: Array<[number, number]> = [];
  let cursor = 0;
  for (let c = 0; c < chunkCount; c++) {
    const remaining = chunkCount - c;
    const end = remaining === 1 ? words.length : chooseSplitIndex(words, cursor, remaining);
    ranges.push([cursor, end]);
    cursor = end;
  }

  const items: PracticeItem[] = ranges.map(([start, end], index) => {
    const slice = words.slice(start, end);
    const startMs = slice[0]?.s ?? segment.startMs;
    const rawEndMs = slice[slice.length - 1]?.e ?? segment.endMs;
    const endMs = rawEndMs > startMs ? rawEndMs : Math.max(startMs + 1, segment.endMs);
    return {
      key: `${segment.id}-chunk-${index}`,
      segmentId: segment.id,
      speakerLabel: segment.speakerLabel,
      source,
      kind: "chunk",
      chunkIndex: index,
      chunkTotal: chunkCount,
      text: slice.map((w) => w.t).join(" "),
      vi: segment.vi,
      startMs,
      endMs,
      wordCount: slice.length,
      words: slice,
    };
  });

  items.push({
    key: `${segment.id}-full`,
    segmentId: segment.id,
    speakerLabel: segment.speakerLabel,
    source,
    kind: "full",
    chunkIndex: chunkCount,
    chunkTotal: chunkCount,
    text: segment.text,
    vi: segment.vi,
    startMs: segment.startMs,
    endMs: segment.endMs,
    wordCount: words.length,
    words,
  });

  return items;
}

export function buildPracticePlan(queue: readonly QueuedSentence[]): PracticeItem[] {
  return queue.flatMap(splitIntoChunks);
}
