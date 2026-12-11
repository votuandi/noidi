export type VocabSaveInput =
  | { kind: "card"; slug: string; version: number; term: string; saved: boolean }
  | {
      kind: "selection";
      slug: string;
      version: number;
      segmentId: string;
      fromWord: number;
      toWord: number;
      saved: boolean;
    };

export type VocabLookupInput = {
  slug: string;
  version: number;
  segmentId: string;
  fromWord: number;
  toWord: number;
  requestId: string;
};

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEGMENT_RE = /^s[1-9][0-9]*$/;
const REQUEST_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;

function isValidSlug(value: unknown): value is string {
  return typeof value === "string" && value.length <= 80 && SLUG_RE.test(value);
}

function isValidVersion(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function isValidSelectionBounds(b: Record<string, unknown>): boolean {
  return (
    typeof b.segmentId === "string" &&
    SEGMENT_RE.test(b.segmentId) &&
    typeof b.fromWord === "number" &&
    typeof b.toWord === "number" &&
    Number.isSafeInteger(b.fromWord) &&
    Number.isSafeInteger(b.toWord) &&
    b.fromWord >= 0 &&
    b.fromWord <= b.toWord
  );
}

export function parseVocabBody(text: string): VocabSaveInput | null {
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const b = value as Record<string, unknown>;
    const keys = Object.keys(b);

    if (keys.length === 4) {
      if (
        !isValidSlug(b.slug) ||
        !isValidVersion(b.version) ||
        typeof b.term !== "string" ||
        CONTROL_CHAR_RE.test(b.term) ||
        typeof b.saved !== "boolean"
      ) {
        return null;
      }
      const term = b.term.trim();
      if (!term || term.length > 60) return null;
      return { kind: "card", slug: b.slug, version: b.version, term, saved: b.saved };
    }

    if (keys.length === 6) {
      if (
        !isValidSlug(b.slug) ||
        !isValidVersion(b.version) ||
        !isValidSelectionBounds(b) ||
        typeof b.saved !== "boolean"
      ) {
        return null;
      }
      return {
        kind: "selection",
        slug: b.slug,
        version: b.version,
        segmentId: b.segmentId as string,
        fromWord: b.fromWord as number,
        toWord: b.toWord as number,
        saved: b.saved,
      };
    }

    return null;
  } catch {
    return null;
  }
}

export function parseLookupBody(text: string): VocabLookupInput | null {
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const b = value as Record<string, unknown>;
    if (
      Object.keys(b).length !== 6 ||
      !isValidSlug(b.slug) ||
      !isValidVersion(b.version) ||
      !isValidSelectionBounds(b) ||
      typeof b.requestId !== "string" ||
      !REQUEST_ID_RE.test(b.requestId)
    ) {
      return null;
    }
    return {
      slug: b.slug,
      version: b.version,
      segmentId: b.segmentId as string,
      fromWord: b.fromWord as number,
      toWord: b.toWord as number,
      requestId: b.requestId,
    };
  } catch {
    return null;
  }
}
