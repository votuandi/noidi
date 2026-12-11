import { createHash } from "node:crypto";
import { withUser, type Db, type DbUser } from "@/lib/db";
import { segmentsFromPayload } from "../player/controls";
import {
  lookupFakeEnabled,
  lookupNetworkEnabled,
  resolveTranscriptSelection,
  type MeaningSource,
  type ResolvedSelection,
} from "./lookup";
import { createInFlightCoordinator, fetchExternalLookup } from "./lookup-provider";
import type { VocabLookupInput } from "./save";

export type WordLookupPayload = {
  term: string;
  termKey: string;
  ipa: string;
  meaningVi: string;
  meaningSource: MeaningSource;
  saved: boolean;
  wordStartMs: number;
  wordEndMs: number;
  sentenceStartMs: number;
  sentenceEndMs: number;
  contextText: string;
};

export type WordLookupOutcome =
  | { kind: "ok"; data: WordLookupPayload }
  | { kind: "not_found" }
  | { kind: "bad_selection" }
  | { kind: "rate_limited" }
  | { kind: "unavailable" }
  | { kind: "failed" };

export type LookupDeps = {
  withUserImpl?: typeof withUser;
  fetchExternal?: typeof fetchExternalLookup;
  coordinator?: ReturnType<typeof createInFlightCoordinator>;
  quotaLimit?: number;
  env?: Record<string, string | undefined>;
};

const defaultCoordinator = createInFlightCoordinator(2);

function hashRequest(lessonId: string, termKey: string, requestId: string): string {
  return createHash("sha256").update(`${lessonId}:${termKey}:${requestId}`).digest("hex");
}

function toPayload(
  selection: ResolvedSelection,
  meaning: { ipa: string; meaningVi: string; meaningSource: MeaningSource },
  saved: boolean,
): WordLookupPayload {
  return {
    term: selection.term,
    termKey: selection.termKey,
    ipa: meaning.ipa,
    meaningVi: meaning.meaningVi,
    meaningSource: meaning.meaningSource,
    saved,
    wordStartMs: selection.wordStartMs,
    wordEndMs: selection.wordEndMs,
    sentenceStartMs: selection.sentenceStartMs,
    sentenceEndMs: selection.sentenceEndMs,
    contextText: selection.contextText,
  };
}

export async function resolvePinnedLessonPayload(
  db: Db,
  userId: string,
  slug: string,
  requestedVersion: number,
): Promise<{ lessonId: string; version: number; payload: unknown } | null> {
  const lesson = await db.one<{ id: string; published: number }>(
    "select id, coalesce(published_version, version) as published from public.lesson where slug = $1 and status = 'published'",
    [slug],
  );
  if (!lesson || requestedVersion > lesson.published) return null;

  const progress = await db.one<{ content_version: number | null; completed_at: string | null }>(
    "select content_version, completed_at from public.lesson_progress where user_id = $1 and lesson_id = $2",
    [userId, lesson.id],
  );
  const pinnedVersion =
    progress &&
    progress.completed_at === null &&
    progress.content_version !== null &&
    progress.content_version <= lesson.published
      ? progress.content_version
      : lesson.published;

  if (requestedVersion !== pinnedVersion) return null;

  const content = await db.one<{ payload: unknown }>(
    "select payload from public.lesson_content where lesson_id = $1 and version = $2",
    [lesson.id, pinnedVersion],
  );
  if (!content) return null;

  return { lessonId: lesson.id, version: pinnedVersion, payload: content.payload };
}

export async function executeWordLookup(
  user: DbUser,
  input: VocabLookupInput,
  deps: LookupDeps = {},
): Promise<WordLookupOutcome> {
  const runWithUser = deps.withUserImpl ?? withUser;
  const runExternal = deps.fetchExternal ?? fetchExternalLookup;
  const coordinator = deps.coordinator ?? defaultCoordinator;
  const quotaLimit = deps.quotaLimit ?? 20;
  const env = deps.env ?? process.env;

  type ReadStep =
    | { kind: "done"; outcome: WordLookupOutcome }
    | {
        kind: "miss";
        lessonId: string;
        version: number;
        selection: ResolvedSelection;
        saved: boolean;
        requestHash: string;
      };

  // Bước 1 (DB ngắn): xác thực phiên bản ghim, vocab duyệt, cache DB và trạng thái đã lưu.
  const readStep: ReadStep = await runWithUser(user, async (db) => {
    const pinned = await resolvePinnedLessonPayload(db, user.id, input.slug, input.version);
    if (!pinned) return { kind: "done", outcome: { kind: "not_found" } };

    const parsedSegments = segmentsFromPayload(pinned.payload);
    if (!parsedSegments || !parsedSegments.segments.some((s) => s.id === input.segmentId)) {
      return { kind: "done", outcome: { kind: "not_found" } };
    }

    const selection = resolveTranscriptSelection(
      pinned.payload,
      input.segmentId,
      input.fromWord,
      input.toWord,
    );
    if (!selection) return { kind: "done", outcome: { kind: "bad_selection" } };

    const savedRow = await db.one<{ found: number }>(
      "select 1 as found from public.vocab_item where user_id = $1 and lesson_id = $2 and lower(term) = $3 limit 1",
      [user.id, pinned.lessonId, selection.termKey],
    );
    const saved = savedRow !== null;
    const requestHash = hashRequest(pinned.lessonId, selection.termKey, input.requestId);

    if (selection.approved) {
      await db.one<{ recorded: boolean }>(
        "select public.record_vocab_lookup($1, $2, $3, $4) as recorded",
        [pinned.lessonId, selection.termKey, selection.term, requestHash],
      );
      return {
        kind: "done",
        outcome: {
          kind: "ok",
          data: toPayload(
            selection,
            {
              ipa: selection.approved.ipa,
              meaningVi: selection.approved.meaningVi,
              meaningSource: "approved",
            },
            saved,
          ),
        },
      };
    }

    const cached = await db.one<{
      ipa: string;
      meaning_vi: string;
      meaning_source: "auto_dict" | "auto_ai";
    }>(
      "select ipa, meaning_vi, meaning_source from public.vocab_lookup_cache where lesson_id = $1 and content_version = $2 and segment_id = $3 and term_key = $4 and expires_at > now()",
      [pinned.lessonId, pinned.version, selection.segmentId, selection.termKey],
    );
    if (cached) {
      await db.one<{ recorded: boolean }>(
        "select public.record_vocab_lookup($1, $2, $3, $4) as recorded",
        [pinned.lessonId, selection.termKey, selection.term, requestHash],
      );
      return {
        kind: "done",
        outcome: {
          kind: "ok",
          data: toPayload(
            selection,
            {
              ipa: cached.ipa,
              meaningVi: cached.meaning_vi,
              meaningSource: cached.meaning_source,
            },
            saved,
          ),
        },
      };
    }

    return {
      kind: "miss",
      lessonId: pinned.lessonId,
      version: pinned.version,
      selection,
      saved,
      requestHash,
    };
  });

  if (readStep.kind === "done") return readStep.outcome;

  // Nếu dùng provider mặc định và cả fake lẫn network đều tắt → không tiêu quota, trả 503 ngay.
  if (!deps.fetchExternal && !lookupFakeEnabled(env) && !lookupNetworkEnabled(env)) {
    return { kind: "unavailable" };
  }

  const cacheKey = `${readStep.lessonId}:${readStep.version}:${readStep.selection.segmentId}:${readStep.selection.termKey}`;

  // Bước 2 (ngoài DB transaction): gộp miss trùng khóa, kiểm quota ngắn, gọi provider ngoài, ghi cache ngắn.
  const coordinated = await coordinator.run(user.id, cacheKey, async () => {
    const allowed = await runWithUser(user, async (db) => {
      const row = await db.one<{ allowed: boolean }>(
        "select public.consume_vocab_lookup_quota($1) as allowed",
        [quotaLimit],
      );
      return Boolean(row?.allowed);
    });
    if (!allowed) return { kind: "rate_limited" as const };

    const provider = await runExternal({
      term: readStep.selection.term,
      contextText: readStep.selection.contextText,
      payloadIpa: readStep.selection.payloadIpa,
      isPhrase: readStep.selection.isPhrase,
      env,
    });
    if (provider.kind !== "ok") return provider;

    await runWithUser(user, async (db) => {
      await db.query(
        "select public.upsert_vocab_lookup_cache($1, $2, $3, $4, $5, $6, $7, $8, 30)",
        [
          readStep.lessonId,
          readStep.version,
          readStep.selection.segmentId,
          readStep.selection.termKey,
          provider.ipa,
          provider.meaningVi,
          provider.meaningSource,
          provider.providerModel,
        ],
      );
    });

    return provider;
  });

  if (coordinated.status === "rate_limited") return { kind: "rate_limited" };
  if (coordinated.value.kind !== "ok") return { kind: coordinated.value.kind };

  // Bước 3 (DB ngắn): ghi nhận bộ đếm ẩn danh theo requestHash của yêu cầu hiện tại.
  await runWithUser(user, async (db) => {
    await db.one<{ recorded: boolean }>(
      "select public.record_vocab_lookup($1, $2, $3, $4) as recorded",
      [readStep.lessonId, readStep.selection.termKey, readStep.selection.term, readStep.requestHash],
    );
  });

  return {
    kind: "ok",
    data: toPayload(
      readStep.selection,
      {
        ipa: coordinated.value.ipa,
        meaningVi: coordinated.value.meaningVi,
        meaningSource: coordinated.value.meaningSource,
      },
      readStep.saved,
    ),
  };
}
