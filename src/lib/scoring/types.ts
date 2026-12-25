import type { ThresholdLevelKey } from "./thresholds";

export type SpeechProviderName = "azure" | "fake";

export type AssessPurpose = "sentence" | "drill";

export type AssessMode = "repeat" | "shadow_text" | "shadow_blind" | "shadow_passage";

export interface MatchedMinimalPairView {
  wordA: string;
  ipaA?: string;
  wordB: string;
  ipaB?: string;
  audioUrlA: string | null;
  audioUrlB: string | null;
}

export interface MatchedDrillView {
  id: string;
  text: string;
  targetWord?: string;
  audioUrl: string | null;
}

export interface MatchedRuleEvidenceView {
  wordIndex: number;
  word: string;
  phoneme: string | null;
  score: number | null;
  position: "initial" | "medial" | "final" | "any";
}

export interface MatchedErrorRuleView {
  ruleId: string;
  slug: string;
  titleVi: string;
  explainVi: string;
  tipVi: string;
  minimalPairs: MatchedMinimalPairView[];
  drills: MatchedDrillView[];
  evidence: MatchedRuleEvidenceView[];
  lowestScore: number;
}

export type WordErrorType = "none" | "mispronunciation" | "omission" | "insertion";

export interface PhonemeScore {
  phoneme: string;
  score: number | null;
}

export interface WordScore {
  index: number;
  word: string;
  score: number | null;
  errorType: WordErrorType;
  startMs: number | null;
  endMs: number | null;
  phonemes: PhonemeScore[];
}

export interface SavedRecordingView {
  attemptId: string;
  overall: number;
  audioUrl: string;
  createdAt: string;
  words: WordScore[];
}

export interface SavedRecordingPair {
  first: SavedRecordingView | null;
  best: SavedRecordingView | null;
}

export interface ShadowFullHistory {
  firstScore: number;
  bestScore: number;
  latestScore: number;
  attemptCount: number;
}

export interface ShadowFullComparison {
  firstScore: number;
  bestScore: number;
  previousBestScore: number | null;
  attemptCount: number;
  deltaFromFirst: number;
  deltaFromBest: number;
  isNewBest: boolean;
}

export interface AssessmentResult {
  provider: SpeechProviderName;
  referenceText: string;
  locale: string;
  overall: number;
  accuracy: number;
  fluency: number;
  completeness: number;
  prosody: number | null;
  words: WordScore[];
  latencyMs: number;
  audioSeconds: number;
  attemptId?: string;
  savedRecordings?: SavedRecordingPair;
  matchedErrorRules?: MatchedErrorRuleView[];
  shadowFullComparison?: ShadowFullComparison;
}

export interface SpeechQuota {
  usedSeconds: number;
  dailyLimitSeconds: number;
  remainingSeconds: number;
  exceeded: boolean;
}

export interface AssessPersistContext {
  lessonSlug: string;
  segmentId: string;
  mode: AssessMode;
  chunkIndex?: number;
  chunkTotal?: number;
  passageIndex?: number;
  passageSegmentIds?: string[];
  speed?: number;
  peekCount?: number;
}

export interface AssessOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  mode?: AssessMode;
  persist?: AssessPersistContext;
  purpose?: AssessPurpose;
  level?: ThresholdLevelKey;
}

export interface PronunciationAdapter {
  readonly provider: SpeechProviderName;
  assess(
    audio: ArrayBuffer | Uint8Array | Blob,
    referenceText: string,
    locale?: string,
    options?: AssessOptions,
  ): Promise<AssessmentResult>;
}

export type ScoringErrorCode =
  | "timeout"
  | "network"
  | "quota_exceeded"
  | "unauthorized"
  | "locked"
  | "invalid_audio"
  | "provider_error"
  | "unavailable";

export class ScoringError extends Error {
  readonly code: ScoringErrorCode;
  readonly status?: number;
  readonly quota?: SpeechQuota;

  constructor(
    code: ScoringErrorCode,
    message: string,
    options?: { status?: number; quota?: SpeechQuota; cause?: unknown },
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "ScoringError";
    this.code = code;
    this.status = options?.status;
    this.quota = options?.quota;
  }
}
