export type SpeechProviderName = "azure" | "fake";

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
  mode: "repeat";
  chunkIndex?: number;
  chunkTotal?: number;
}

export interface AssessOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  persist?: AssessPersistContext;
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
