import { mainIdeaFrom, type MainIdeaQuestion } from "../listening/passes";
import { publicDictationFrom, type DictationPublicItem } from "../tests/dictation";
import { fullGapsFrom, type GapFullItem } from "../tests/gaps";
import { fullMcqFrom, type McqFullQuestion } from "../tests/mcq";
import { fullSummaryFrom, type SummaryFull } from "../tests/summary";
import { sortCards, vocabFromPayload, type VocabCard } from "../vocab/cards";
import { extractShadowSegmentIds } from "../shadowing/queue";
import { validateShadowPassageIds } from "../shadowing/passages";
import { adminCopy } from "../../content/admin";
import { playerCopy } from "../../content/player";
import "server-only";
import { lessonMediaUrl } from "@/lib/storage/objects";
import { extractShadowPassages, segmentsFromPayload, type PlayerLesson, type PlayerSegment } from "../player/controls";
import { resolveCleanupStatus, type CleanupStatus } from "./recording-cleanup";
import { choosePreviewSource, localSegments } from "./preview";
import { readFile, lstat } from "node:fs/promises";
import path from "node:path";
import { parse } from "yaml";
import { scriptState } from "./script-state";
import { annotationState, parseAnnotations, annotatedSegments, annotatedVocab, usableForPreview } from "./annotation-state";
import { audioState, parseAudioTranscript } from "./audio-state";
import { readConsentStatus, type ConsentStatus } from "./consent";
import type { ScriptView } from "./content-dir";
import { readRunState } from "./pipeline/runs";
import type { AnnotateRunEntry, AudioRunEntry, ImportRunEntry, Report, ScriptRunEntry, TestsRunEntry } from "./pipeline/types";
import { parseTestsCheck } from "./tests-state";
import type { BriefInput } from "./pipeline/types";
import { pipelineEnabled } from "./pipeline/flag";
import { applyContentAiDefaults, getActiveContentAiDefaults } from "./ai-settings";
import { contentRoot, getPipelineOptions, getVoiceOptions, runPipeline } from "./pipeline/run";
import { cache } from "react";
import { requireAdmin } from "@/lib/auth/session";
import { withUser, type Tables } from "@/lib/db";
import { isValidSlug, listLessons, readLesson, resolveContentRoot } from "./content-dir";
import { summarizeLessonStatuses, type LessonStatusResult } from "./lesson-status";
import { parseMonitoringUrl } from "./monitoring-links";
import { parseStatusFilter, parseTranscript, type LessonStatus, type ReviewItems, type TranscriptLine } from "./review";

export async function getLessonStatusCounts(): Promise<LessonStatusResult> {
  const user = await requireAdmin("/admin/dashboard");
  try {
    const data = await withUser(user, (db) => db.query<{ status: string }>("select status from public.lesson"));
    return summarizeLessonStatuses({ data, error: null });
  } catch { return { kind: "error" }; }
}

export async function getListenPassCount(): Promise<{ kind: "ok"; count: number } | { kind: "error" }> {
  const user = await requireAdmin("/admin/dashboard");
  try {
    const result = await withUser(user, db => db.one<{ count: number }>("select public.admin_listen_pass_count(7) as count"));
    return result ? { kind: "ok", count: result.count } : { kind: "error" };
  } catch { return { kind: "error" }; }
}

export type AdminCommuteStats = {
  commuteMinutes: number;
  totalMinutes: number;
};

export async function getAdminCommuteStats(): Promise<
  { kind: "ok"; data: AdminCommuteStats } | { kind: "error" }
> {
  const user = await requireAdmin("/admin/dashboard");
  try {
    const row = await withUser(user, (db) =>
      db.one<{
        commute_minutes: string | number | null;
        total_minutes: string | number | null;
      }>("select commute_minutes, total_minutes from public.admin_commute_stats(7)"),
    );
    if (!row) return { kind: "error" };
    return {
      kind: "ok",
      data: {
        commuteMinutes: Math.max(0, Math.floor(toStatNumber(row.commute_minutes) ?? 0)),
        totalMinutes: Math.max(0, Math.floor(toStatNumber(row.total_minutes) ?? 0)),
      },
    };
  } catch {
    return { kind: "error" };
  }
}

export type AdminTodaySessionStats = {
  todaySessions: number;
  totalSessions: number;
};

export async function getAdminTodaySessionStats(): Promise<
  { kind: "ok"; data: AdminTodaySessionStats } | { kind: "error" }
> {
  const user = await requireAdmin("/admin/dashboard");
  try {
    const row = await withUser(user, (db) =>
      db.one<{
        today_sessions: string | number | null;
        total_sessions: string | number | null;
      }>("select today_sessions, total_sessions from public.admin_today_session_stats(7)"),
    );
    if (!row) return { kind: "error" };
    return {
      kind: "ok",
      data: {
        todaySessions: Math.max(0, Math.floor(toStatNumber(row.today_sessions) ?? 0)),
        totalSessions: Math.max(0, Math.floor(toStatNumber(row.total_sessions) ?? 0)),
      },
    };
  } catch {
    return { kind: "error" };
  }
}

export type AdminSpeechStats = {
  secondsToday: number;
  usersHitLimitToday: number;
  p95LatencyMs7d: number | null;
  totalAssessments7d: number;
};

export async function getAdminSpeechStats(): Promise<
  { kind: "ok"; data: AdminSpeechStats } | { kind: "error" }
> {
  const user = await requireAdmin("/admin/dashboard");
  try {
    const row = await withUser(user, (db) =>
      db.one<{
        seconds_today: string | number | null;
        users_hit_limit_today: string | number | null;
        p95_latency_ms_7d: string | number | null;
        total_assessments_7d: string | number | null;
      }>("select * from public.admin_speech_stats($1)", ["Asia/Ho_Chi_Minh"]),
    );
    if (!row) return { kind: "error" };
    return {
      kind: "ok",
      data: {
        secondsToday: toStatNumber(row.seconds_today) ?? 0,
        usersHitLimitToday: Math.floor(toStatNumber(row.users_hit_limit_today) ?? 0),
        p95LatencyMs7d:
          row.p95_latency_ms_7d === null || row.p95_latency_ms_7d === undefined
            ? null
            : Math.round(toStatNumber(row.p95_latency_ms_7d) ?? 0),
        totalAssessments7d: Math.floor(toStatNumber(row.total_assessments_7d) ?? 0),
      },
    };
  } catch {
    return { kind: "error" };
  }
}

export type AdminRecordingCleanupStatus = {
  startedAt: string;
  status: CleanupStatus;
  /** Dòng còn "running" quá lâu: function bị ngắt giữa chừng, được hiển thị là lỗi. */
  interrupted: boolean;
  deletedFiles: number;
  errorMessage: string | null;
};

/** Lần chạy gần nhất của job xóa bản ghi quá hạn; data = null khi chưa chạy lần nào. */
export async function getAdminRecordingCleanupStatus(): Promise<
  { kind: "ok"; data: AdminRecordingCleanupStatus | null } | { kind: "error" }
> {
  const user = await requireAdmin("/admin/dashboard");
  try {
    const row = await withUser(user, (db) =>
      db.one<{ started_at: string; status: CleanupStatus; deleted_files: number; error_message: string | null }>(
        "select started_at, status, deleted_files, error_message from public.recording_cleanup_run order by started_at desc limit 1",
      ),
    );
    return {
      kind: "ok",
      data: row && { startedAt: row.started_at, ...resolveCleanupStatus(row.status, row.started_at), deletedFiles: row.deleted_files, errorMessage: row.error_message },
    };
  } catch {
    return { kind: "error" };
  }
}

export type AdminLessonListeningStats = {
  learnerCount: number;
  avgScore: number | null;
  topMissed: {
    segmentId: string;
    missCount: number;
    speaker: string | null;
    text: string | null;
  }[];
};

function toStatNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function parseTopMissed(
  raw: unknown,
  transcript: TranscriptLine[] | null,
): AdminLessonListeningStats["topMissed"] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, TranscriptLine>();
  for (const line of transcript ?? []) {
    byId.set(line.id, line);
  }
  const result: AdminLessonListeningStats["topMissed"] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const { segmentId, missCount } = item as { segmentId?: unknown; missCount?: unknown };
    if (typeof segmentId !== "string" || !segmentId.trim()) continue;
    const count = toStatNumber(missCount);
    if (count === null || count < 0) continue;
    const line = byId.get(segmentId);
    result.push({
      segmentId,
      missCount: Math.floor(count),
      speaker: line?.speaker ?? null,
      text: line?.text ?? null,
    });
    if (result.length >= 3) break;
  }
  return result;
}

export type SystemLessonSummary = Pick<Tables<"lesson">, "id" | "slug" | "title" | "cefr" | "accent" | "duration_ms" | "version" | "updated_at"> & {
  status: LessonStatus;
  learnerCount: number;
  avgScore: number | null;
};
export type SystemLessonDetail = {
  publishedVersion: number | null;
  lesson: Tables<"lesson"> & { status: LessonStatus };
  transcript: TranscriptLine[] | null;
  hasContent: boolean;
  review: ReviewItems | null;
  events: Tables<"lesson_status_event">[];
  listeningStats: AdminLessonListeningStats;
};

export async function listSystemLessons(status: LessonStatus | null): Promise<{ kind: "ok"; data: SystemLessonSummary[] } | { kind: "error" }> {
  const user = await requireAdmin("/admin/lessons");
  try {
    // Admin đọc mọi bài qua policy is_admin() (RLS, role noidi_app); số liệu nghe chỉ qua RPC gộp.
    const { rows, overview } = await withUser(user, async (db) => {
      const [lessonRows, overviewRows] = await Promise.all([
        db.query<Omit<SystemLessonSummary, "status" | "learnerCount" | "avgScore"> & { status: string }>(
          `select id, slug, title, cefr, accent, duration_ms, status, version, updated_at from public.lesson
           where $1::text is null or status = $1 order by updated_at desc`,
          [status],
        ),
        db.query<{ lesson_id: string; learner_count: number; avg_score: number | string | null }>(
          "select lesson_id, learner_count, avg_score from public.admin_lessons_listening_overview()",
        ),
      ]);
      return { rows: lessonRows, overview: overviewRows };
    });
    const statsByLesson = new Map<string, { learnerCount: number; avgScore: number | null }>();
    for (const row of overview) {
      statsByLesson.set(row.lesson_id, {
        learnerCount: Number(row.learner_count) || 0,
        avgScore: toStatNumber(row.avg_score),
      });
    }
    const lessons: SystemLessonSummary[] = [];
    for (const lesson of rows) {
      const lessonStatus = parseStatusFilter(lesson.status);
      if (!lessonStatus) return { kind: "error" };
      const stat = statsByLesson.get(lesson.id);
      lessons.push({
        ...lesson,
        status: lessonStatus,
        learnerCount: stat?.learnerCount ?? 0,
        avgScore: stat?.avgScore ?? null,
      });
    }
    return { kind: "ok", data: lessons };
  } catch { return { kind: "error" }; }
}

export const getSystemLesson = cache(async (slug: string): Promise<{ kind: "ok"; data: SystemLessonDetail } | { kind: "not-found" } | { kind: "error" }> => {
  const user = await requireAdmin(isValidSlug(slug) ? `/admin/lessons/system/${slug}` : "/admin/lessons");
  if (!isValidSlug(slug)) return { kind: "not-found" };
  try {
    const found = await withUser(user, async (db) => {
      const lesson = await db.one<Tables<"lesson">>("select * from public.lesson where slug = $1", [slug]);
      if (!lesson) return null;
      const [content, review, events, stats] = await Promise.all([
        db.one<{ payload: unknown }>("select payload from public.lesson_content where lesson_id = $1 and version = $2", [lesson.id, lesson.version]),
        db.one<Tables<"lesson_review">>("select * from public.lesson_review where lesson_id = $1 and version = $2", [lesson.id, lesson.version]),
        db.query<Tables<"lesson_status_event">>("select * from public.lesson_status_event where lesson_id = $1 order by created_at desc limit 50", [lesson.id]),
        db.one<{ learner_count: number; avg_score: number | string | null; top_missed: unknown }>(
          "select learner_count, avg_score, top_missed from public.admin_lesson_listening_stats($1)",
          [lesson.id],
        ),
      ]);
      return { lesson, content, review, events, stats };
    });
    if (!found) return { kind: "not-found" };
    const { lesson, content, review: items, events, stats } = found;
    const status = parseStatusFilter(lesson.status);
    if (!status) return { kind: "error" };
    const transcript = parseTranscript(content?.payload);
    const listeningStats: AdminLessonListeningStats = {
      learnerCount: Number(stats?.learner_count) || 0,
      avgScore: toStatNumber(stats?.avg_score),
      topMissed: parseTopMissed(stats?.top_missed, transcript),
    };
    return { kind: "ok", data: {
      publishedVersion: lesson.published_version ?? (status === "draft" ? null : lesson.version),
      lesson: { ...lesson, status }, transcript, hasContent: content !== null,
      review: items ? { listened: items.listened, timing: items.timing, translation: items.translation, tests: items.tests, source_license: items.source_license, no_internal: items.no_internal } : null,
      events,
      listeningStats,
    } };
  } catch { return { kind: "error" }; }
});

export const listProductionLessons = cache(async () => {
  await requireAdmin("/admin/lessons");
  const result = await listLessons(contentRoot());
  if (result.kind !== "ok") return result;
  const data = await Promise.all(result.data.map(async (lesson) => {
    if (lesson.briefValid) return lesson;
    const brief = await readBriefInput(lesson.slug);
    return brief ? { ...lesson, title: brief.title, cefr: brief.cefr, briefValid: true, accents: [...new Set(brief.speakers.map((s) => s.accent))] } : lesson;
  }));
  return { kind: "ok" as const, data };
});

async function readBriefInput(slug: string): Promise<BriefInput | null> {
  if (!isValidSlug(slug)) return null;
  try {
    const raw = parse(await readFile(path.join(contentRoot(), slug, "brief.yaml"), "utf8"));
    if (!raw || typeof raw !== "object" || ![raw.topic, raw.title, raw.situation].every((v) => typeof v === "string") ||
      !["A2", "B1", "B2"].includes(raw.cefr) || !Array.isArray(raw.speakers) || raw.speakers.length < 1 || raw.speakers.length > 3 ||
      !raw.speakers.every((s: Record<string, unknown>) => s && typeof s.id === "string" && typeof s.name === "string" && typeof s.accent === "string" && (s.role === undefined || typeof s.role === "string")) ||
      !Array.isArray(raw.focus) || !raw.focus.every((v: unknown) => typeof v === "string")) return null;
    return { topic: raw.topic, title: raw.title, situation: raw.situation, cefr: raw.cefr,
      form: raw.speakers.length === 1 ? "monologue" : "dialogue", speakers: raw.speakers.map((s: { name: string; accent: string; role?: string }) => ({ name: s.name, accent: s.accent, role: s.role ?? "" })), focus: raw.focus,
      ...(typeof raw.wpm === "number" ? { wpm: raw.wpm } : {}), ...(typeof raw.notes === "string" ? { notes: raw.notes } : {}) };
  } catch { return null; }
}

export const getProductionLesson = cache(async (slug: string) => {
  await requireAdmin(isValidSlug(slug) ? `/admin/lessons/${slug}` : "/admin/lessons");
  const result = await readLesson(contentRoot(), slug);
  if (result.kind !== "ok") return result;
  if (!result.data.scriptData && result.data.script !== "missing") {
    const normalized = await readScriptView(slug);
    if (normalized) { result.data.scriptData = normalized.view; result.data.script = normalized.state; }
  }
  const briefInput = await readBriefInput(slug);
  if (!briefInput) return { ...result, data: { ...result.data, briefInput: null } };
  const brief = { ...briefInput, speakers: briefInput.speakers.map((s, i) => ({ ...s, id: "ABC"[i], role: s.role ?? "" })) };
  return { ...result, data: { ...result.data, title: brief.title, cefr: brief.cefr, briefValid: true, brief, briefInput } };
});

export async function getMonitoringLinks() {
  await requireAdmin("/admin/dashboard");
  return {
    posthog: parseMonitoringUrl(process.env.NOIDI_ADMIN_POSTHOG_URL),
    sentry: parseMonitoringUrl(process.env.NOIDI_ADMIN_SENTRY_URL),
  };
}


async function withContentAiDefaults(
  options: Awaited<ReturnType<typeof getPipelineOptions>> | null,
) {
  if (!options || !options.ok) return options;
  const defaults = await getActiveContentAiDefaults();
  return { ok: true as const, ...applyContentAiDefaults(options, defaults) };
}

export async function getPipelineContext(path: string) {
  await requireAdmin(path);
  const enabled = pipelineEnabled();
  return {
    enabled,
    options: enabled ? await withContentAiDefaults(await getPipelineOptions()) : null,
  };
}

export async function getNewLessonContext() {
  await requireAdmin("/admin/lessons/new");
  const enabled = pipelineEnabled();
  const [options, listed] = await Promise.all([
    enabled ? withContentAiDefaults(await getPipelineOptions()) : Promise.resolve(null),
    enabled ? listProductionLessons() : Promise.resolve({ kind: "unavailable" as const }),
  ]);
  const approvedScripts =
    listed.kind === "ok"
      ? listed.data
          .filter((item) => item.script === "approved")
          .map((item) => ({
            slug: item.slug,
            title: item.title ?? item.slug,
            cefr: item.cefr ?? "B1",
          }))
      : [];
  return {
    enabled,
    options,
    approvedScripts,
    asrFakeEnabled: process.env.NOIDI_ASR_FAKE === "1",
  };
}


// Reader cũ yêu cầu role; schema kịch bản cho phép thiếu role.
async function readScriptView(slug: string): Promise<{ view: ScriptView; state: ReturnType<typeof scriptState> } | null> {
  try {
    const raw = JSON.parse(await readFile(path.join(contentRoot(), slug, "script.json"), "utf8"));
    if (!raw || !Array.isArray(raw.speakers) || !raw.speakers.every((v: Record<string, unknown>) => v && typeof v.id === "string" && typeof v.name === "string" && typeof v.accent === "string" && (v.role === undefined || typeof v.role === "string")) ||
      !Array.isArray(raw.lines) || !raw.lines.every((v: Record<string, unknown>) => v && [v.id, v.speaker, v.text].every((x) => typeof x === "string")) ||
      !Array.isArray(raw.vocab) || !raw.vocab.every((v: Record<string, unknown>) => v && typeof v.term === "string" && typeof v.lineId === "string") ||
      !Array.isArray(raw.keyPoints) || !raw.keyPoints.every((v: unknown) => typeof v === "string") ||
      !Array.isArray(raw.focus) || !raw.focus.every((v: Record<string, unknown>) => v && typeof v.point === "string" && Array.isArray(v.lineIds) && v.lineIds.every((x) => typeof x === "string"))) return null;
    const view: ScriptView = { lines: raw.lines, vocab: raw.vocab, keyPoints: raw.keyPoints, focus: raw.focus,
      speakers: raw.speakers.map((s: { id: string; name: string; accent: string; role?: string }) => ({ id: s.id, name: s.name, accent: s.accent, role: s.role ?? "" })) };
    return { view, state: scriptState(raw) };
  } catch { return null; }
}

export async function getScriptTab(slug: string) {
  await requireAdmin(isValidSlug(slug) ? `/admin/lessons/${slug}/script` : "/admin/lessons");
  if (!isValidSlug(slug)) return { lesson: { kind: "not-found" as const }, active: null, history: [], report: null, checkError: null };
  const root = contentRoot();
  const [lesson, runs] = await Promise.all([getProductionLesson(slug), readRunState(root, slug, "script")]);
  if (lesson.kind === "ok" && !lesson.data.scriptData && lesson.data.script !== "missing") {
    const normalized = await readScriptView(slug);
    if (normalized) { lesson.data.scriptData = normalized.view; lesson.data.script = normalized.state; }
  }
  let report: Report | null = null;
  let checkError: string | null = null;
  if (pipelineEnabled() && lesson.kind === "ok" && lesson.data.scriptData && !runs.active) {
    const checked = await runPipeline<{ state: "draft" | "approved" | "modified"; report: Report }>(["check", slug, "--json", "--no-write", "--root", root]);
    if (checked.ok) { report = checked.report; lesson.data.script = checked.state; }
    else checkError = checked.error;
  }
  return { lesson, ...runs, history: runs.history.filter((r): r is ScriptRunEntry => r.kind === "script"), report, checkError };
}

async function audioJson(file: string): Promise<Record<string, unknown> | null> {
  try {
    if (!(await lstat(file)).isFile()) return {};
    const value: unknown = JSON.parse(await readFile(file, "utf8"));
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  } catch (error) { return (error as NodeJS.ErrnoException).code === "ENOENT" ? null : {}; }
}

export async function getAudioTab(slug: string) {
  await requireAdmin(isValidSlug(slug) ? `/admin/lessons/${slug}/audio` : "/admin/lessons");
  const enabled = pipelineEnabled();
  if (!isValidSlug(slug)) return { lesson: { kind: "not-found" as const }, active: null, history: [] as AudioRunEntry[],
    importHistory: [] as ImportRunEntry[], audio: null, audioState: "missing" as const, scriptState: "missing" as const,
    voiceOptions: null, consent: null as ConsentStatus | null, isRecorded: false, enabled };
  const root = contentRoot(), folder = path.join(root, slug);
  const [lesson, runs, importRuns, raw, script, hasM4a, voiceOptions, consent] = await Promise.all([
    getProductionLesson(slug), readRunState(root, slug, "audio"), readRunState(root, slug, "import"),
    audioJson(path.join(folder, "audio/transcript.json")),
    audioJson(path.join(folder, "script.json")), lstat(path.join(folder, "audio/audio.m4a")).then((s) => s.isFile()).catch(() => false),
    enabled ? getVoiceOptions() : Promise.resolve(null), readConsentStatus(folder),
  ]);
  const audio = parseAudioTranscript(raw);
  const active = runs.active ?? importRuns.active;
  const isRecorded =
    audio?.source === "original-recorded" ||
    active?.kind === "import" ||
    importRuns.history.length > 0;
  return { lesson, active, history: runs.history.filter((r): r is AudioRunEntry => r.kind === "audio"),
    importHistory: importRuns.history.filter((r): r is ImportRunEntry => r.kind === "import"),
    audio, audioState: audioState(raw, audio, script, hasM4a), scriptState: lesson.kind === "ok" ? lesson.data.script : "missing" as const,
    voiceOptions, consent, isRecorded, enabled };
}

export async function getCaptionsTab(slug: string) {
  await requireAdmin(isValidSlug(slug) ? `/admin/lessons/${slug}/captions` : "/admin/lessons");
  const enabled = pipelineEnabled();
  if (!isValidSlug(slug)) return { lesson: { kind: "not-found" as const }, active: null, history: [], audio: null,
    audioState: "missing" as const, annotations: null, annotationState: "missing" as const, options: null, enabled };
  const root = contentRoot(), folder = path.join(root, slug);
  const [lesson, runs, transcript, raw, rawOptions] = await Promise.all([
    getProductionLesson(slug), readRunState(root, slug, "annotate"), audioJson(path.join(folder, "audio/transcript.json")),
    audioJson(path.join(folder, "annotations.json")), enabled ? getPipelineOptions() : Promise.resolve(null),
  ]);
  const options = await withContentAiDefaults(rawOptions);
  const audio = parseAudioTranscript(transcript), annotations = parseAnnotations(raw);
  return { lesson, active: runs.active, history: runs.history.filter((r): r is AnnotateRunEntry => r.kind === "annotate"),
    audio, audioState: lesson.kind === "ok" ? lesson.data.audio : "missing" as const, annotations,
    annotationState: annotationState(raw, annotations, audio?.lines ?? null), options, enabled };
}

export async function getTestsTab(slug: string) {
  await requireAdmin(isValidSlug(slug) ? `/admin/lessons/${slug}/tests` : "/admin/lessons");
  const enabled = pipelineEnabled();
  if (!isValidSlug(slug)) return { lesson: { kind: "not-found" as const }, active: null, history: [] as TestsRunEntry[], audio: null,
    audioUrl: null as string | null, durationMs: 0, annotationsVi: {} as Record<string, string>,
    captionsState: "missing" as const, check: null, options: null, enabled };
  const root = contentRoot(), folder = path.join(root, slug);
  const [lesson, runs, transcript, rawAnnotations, rawOptions] = await Promise.all([
    getProductionLesson(slug), readRunState(root, slug, "tests"), audioJson(path.join(folder, "audio/transcript.json")),
    audioJson(path.join(folder, "annotations.json")),
    enabled ? getPipelineOptions() : Promise.resolve(null),
  ]);
  const options = await withContentAiDefaults(rawOptions);
  const parsedAudio = parseAudioTranscript(transcript);
  const parsedAnnotations = parseAnnotations(rawAnnotations);
  const annotationsVi: Record<string, string> = {};
  if (parsedAnnotations) {
    for (const seg of parsedAnnotations.segments) {
      if (seg.vi.trim()) annotationsVi[seg.id] = seg.vi;
    }
  }
  const check = enabled && !runs.active ? parseTestsCheck(await runPipeline<object>(["tests-check", slug, "--json", "--root", root])) : null;
  return { lesson, active: runs.active, history: runs.history.filter((r): r is TestsRunEntry => r.kind === "tests"), audio: parsedAudio,
    audioUrl: parsedAudio ? `/admin/lessons/${slug}/audio/file/audio.m4a?v=${encodeURIComponent(parsedAudio.createdAt)}` : null,
    durationMs: parsedAudio?.durationMs ?? 0,
    annotationsVi,
    captionsState: lesson.kind === "ok" ? lesson.data.captions : "missing" as const, check, options, enabled };
}

export async function getPublishTab(slug: string) {
  const admin = await requireAdmin(isValidSlug(slug) ? `/admin/lessons/${slug}/publish` : "/admin/lessons");
  const enabled = pipelineEnabled();
  if (!isValidSlug(slug)) return { lesson: { kind: "not-found" as const }, enabled, pack: null, system: null, dbError: false, isRecorded: false, consentOk: true, consentError: null as string | null };
  const root = contentRoot();
  const folder = path.join(root, slug);
  const [lesson, pack, system, rawAudio, consent] = await Promise.all([
    getProductionLesson(slug),
    enabled ? runPipeline<{ lesson: unknown }>(["package", slug, "--json", "--no-write", "--root", root]) : Promise.resolve(null),
    withUser(admin, (db) => db.one<{ version: number; published_version: number | null; status: string }>("select version, published_version, status from public.lesson where slug = $1", [slug]))
      .then((row) => ({ row, error: false }), () => ({ row: null, error: true })),
    audioJson(path.join(folder, "audio/transcript.json")),
    readConsentStatus(folder),
  ]);
  const parsedAudio = parseAudioTranscript(rawAudio);
  const isRecorded = parsedAudio?.source === "original-recorded";
  const consentOk = isRecorded ? consent.ok : true;
  const consentError = isRecorded && !consent.ok ? consent.error : null;
  return { lesson, enabled, pack: pack ? { ok: pack.ok, issues: pack.ok ? [] : pack.issues ?? [{ message: pack.error }] } : null,
    system: system.row, dbError: system.error, isRecorded, consentOk, consentError };
}

async function readLocalShadowPassages(slug: string): Promise<string[][] | null> {
  try {
    const raw: unknown = JSON.parse(
      await readFile(path.join(contentRoot(), slug, "shadow-passages.json"), "utf8"),
    );
    const data =
      raw && typeof raw === "object" && !Array.isArray(raw) && "passages" in raw
        ? (raw as { passages?: unknown }).passages
        : raw;
    return extractShadowPassages({ shadowPassages: data });
  } catch {
    return null;
  }
}

export type PreviewResult = { kind: "ok"; mainIdea: (MainIdeaQuestion & { answer: number }) | null; previewMcq: McqFullQuestion[]; previewGaps: GapFullItem[]; previewDictation: DictationPublicItem[]; previewSummary: SummaryFull | null; shadowSegmentIds: string[]; shadowPassages: string[][] | null; source: "local" | "db"; dbStatus: LessonStatus | null; hasOther: boolean; lesson: PlayerLesson | null; vocab: VocabCard[]; base: string; version: number | null; edit: { canSave: boolean; reason: string | null } } | { kind: "not-found" } | { kind: "error" };
export async function getPreviewLesson(slug: string, requested: "db" | null): Promise<PreviewResult> {
  const admin = await requireAdmin(isValidSlug(slug) ? `/admin/lessons/${slug}/preview` : "/admin/lessons");
  if (!isValidSlug(slug)) return { kind: "not-found" };
  try {
    const [local, stored] = await Promise.all([
      getProductionLesson(slug),
      withUser(admin, async db => {
        const lesson = await db.one<Tables<"lesson">>("select * from public.lesson where slug = $1", [slug]);
        const content = lesson ? await db.one<{ payload: unknown; media: unknown }>("select c.payload, coalesce(c.media, l.media) as media from public.lesson_content c join public.lesson l on l.id = c.lesson_id where c.lesson_id = $1 and c.version = $2", [lesson.id, lesson.version]) : null;
        return { lesson, content };
      }),
    ]);
    const source = choosePreviewSource({ requested, hasLocal: local.kind === "ok", hasDb: stored.lesson !== null });
    if (!source) return { kind: "not-found" };
    const dbStatus = stored.lesson ? parseStatusFilter(stored.lesson.status) : null;
    let lesson: PlayerLesson | null = null;
    let vocab: VocabCard[] = [];
    let mainIdea: (MainIdeaQuestion & { answer: number }) | null = null;
    let previewMcq: McqFullQuestion[] = [];
    let previewGaps: GapFullItem[] = [];
    let previewDictation: DictationPublicItem[] = [];
    let previewSummary: SummaryFull | null = null;
    let shadowSegmentIds: string[] = [];
    let shadowPassages: string[][] | null = null;
    let base = String(stored.lesson?.version ?? "");
    let edit = { canSave: true, reason: null as string | null };
    if (source === "local" && local.kind === "ok") {
      let localTests: unknown = null;
      const [testsRaw, localShadowPassages, tab] = await Promise.all([
        readFile(path.join(contentRoot(), slug, "tests.json"), "utf8").catch(() => null),
        readLocalShadowPassages(slug),
        getCaptionsTab(slug),
      ]);
      shadowPassages = localShadowPassages;
      if (testsRaw) {
        try {
          localTests = JSON.parse(testsRaw);
          mainIdea = mainIdeaFrom(localTests);
          shadowSegmentIds = extractShadowSegmentIds({ tests: localTests });
        } catch { /* Older local lessons may have no tests. */ }
      }
      base = tab.audio?.createdAt ?? "";
      edit = { canSave: tab.enabled && !tab.active, reason: !tab.enabled ? playerCopy.edit.errors.localOff : tab.active ? playerCopy.edit.errors.running : null };
      if (tab.audio && tab.audioState !== "missing" && tab.audioState !== "invalid") {
        const speakers = local.data.scriptData?.speakers ?? local.data.brief?.speakers ?? [];
        const annotated = tab.annotations !== null && usableForPreview(tab.annotationState);
        const segments = annotated ? annotatedSegments(tab.audio.lines, speakers, tab.annotations!) : localSegments(tab.audio.lines, speakers);
        if (annotated && segments.length) vocab = sortCards(annotatedVocab(tab.annotations!), segments.map(s => s.id));
        if (segments.length) {
          const videoUrl = tab.audio.video
            ? `/admin/lessons/${slug}/audio/file/video.mp4?v=${encodeURIComponent(tab.audio.createdAt)}`
            : null;
          lesson = { slug, title: local.data.title ?? slug, audioUrl: `/admin/lessons/${slug}/audio/file/audio.m4a?v=${encodeURIComponent(tab.audio.createdAt)}`, videoUrl, durationMs: tab.audio.durationMs, annotated, segments };
          if (localTests && typeof localTests === "object" && !Array.isArray(localTests) && "mcq" in localTests && Array.isArray(localTests.mcq)) {
            const byId = new Map(segments.map(s => [s.id, s]));
            const withTiming = localTests.mcq.map(item => {
              if (!item || typeof item !== "object" || Array.isArray(item)) return item;
              const seg = "segmentId" in item && typeof item.segmentId === "string" ? byId.get(item.segmentId) : undefined;
              return { ...item, startMs: seg?.startMs ?? 0, endMs: seg?.endMs ?? 0 };
            });
            previewMcq = fullMcqFrom({ tests: { mcq: withTiming } });
          }
          if (localTests && typeof localTests === "object" && !Array.isArray(localTests) && "gaps" in localTests && Array.isArray(localTests.gaps)) {
            previewGaps = fullGapsFrom({ tests: { gaps: localTests.gaps } });
          }
          if (localTests && typeof localTests === "object" && !Array.isArray(localTests) && "dictation" in localTests && Array.isArray(localTests.dictation)) {
            previewDictation = publicDictationFrom({ tests: { dictation: localTests.dictation } });
          }
          if (localTests && typeof localTests === "object" && !Array.isArray(localTests) && "summary" in localTests) {
            previewSummary = fullSummaryFrom({ tests: { summary: localTests.summary } });
          }
        }
      }
    } else if (stored.lesson) {
      mainIdea = mainIdeaFrom((stored.content?.payload as { tests?: unknown } | undefined)?.tests);
      previewMcq = fullMcqFrom(stored.content?.payload);
      previewGaps = fullGapsFrom(stored.content?.payload);
      previewDictation = publicDictationFrom(stored.content?.payload);
      previewSummary = fullSummaryFrom(stored.content?.payload);
      shadowSegmentIds = extractShadowSegmentIds(stored.content?.payload);
      shadowPassages = extractShadowPassages(stored.content?.payload);
      const segments = segmentsFromPayload(stored.content?.payload);
      const media = stored.content?.media;
      if (segments && media && typeof media === "object" && !Array.isArray(media) && "audio" in media && typeof media.audio === "string") {
        let videoUrl: string | null = null;
        if ("video" in media && typeof media.video === "string" && media.video.trim()) {
          try { videoUrl = lessonMediaUrl(media.video); } catch { videoUrl = null; }
        }
        try { lesson = { slug, title: stored.lesson.title, audioUrl: lessonMediaUrl(media.audio), videoUrl, durationMs: stored.lesson.duration_ms, ...segments }; } catch { /* Media không hợp lệ → không có audio. */ }
      }
    }
    if (source === "db" && lesson) vocab = sortCards(vocabFromPayload(stored.content?.payload), lesson.segments.map(s => s.id));
    return { kind: "ok", mainIdea, previewMcq, previewGaps, previewDictation, previewSummary, shadowSegmentIds, shadowPassages, source, dbStatus, hasOther: local.kind === "ok" && stored.lesson !== null, lesson, vocab, base, version: source === "db" ? stored.lesson!.version : null, edit };
  } catch { return { kind: "error" }; }
}

export type ShadowPassagesPageResult =
  | {
      kind: "ok";
      slug: string;
      title: string;
      source: "local" | "db";
      hasOther: boolean;
      dbStatus: LessonStatus | null;
      segments: PlayerSegment[];
      savedPassages: string[][] | null;
      base: string;
      version: number | null;
      edit: { canSave: boolean; reason: string | null };
    }
  | { kind: "not-found" }
  | { kind: "error" };

export async function getShadowPassagesPage(
  slug: string,
  requested: "db" | null,
): Promise<ShadowPassagesPageResult> {
  const admin = await requireAdmin(
    isValidSlug(slug) ? `/admin/lessons/${slug}/shadow-passages` : "/admin/lessons",
  );
  if (!isValidSlug(slug)) return { kind: "not-found" };

  try {
    const [local, stored] = await Promise.all([
      getProductionLesson(slug),
      withUser(admin, async (db) => {
        const lesson = await db.one<Tables<"lesson">>(
          "select * from public.lesson where slug = $1",
          [slug],
        );
        const content = lesson
          ? await db.one<{ payload: unknown }>(
              "select payload from public.lesson_content where lesson_id = $1 and version = $2",
              [lesson.id, lesson.version],
            )
          : null;
        return { lesson, content };
      }),
    ]);

    const source = choosePreviewSource({
      requested,
      hasLocal: local.kind === "ok",
      hasDb: stored.lesson !== null,
    });
    if (!source) return { kind: "not-found" };

    const dbStatus = stored.lesson ? parseStatusFilter(stored.lesson.status) : null;
    const hasOther = local.kind === "ok" && stored.lesson !== null;

    if (source === "local" && local.kind === "ok") {
      const [tab, rawSaved] = await Promise.all([
        getCaptionsTab(slug),
        readLocalShadowPassages(slug),
      ]);
      const base = tab.audio?.createdAt ?? "";
      const edit = {
        canSave: tab.enabled && !tab.active && Boolean(base),
        reason: !tab.enabled
          ? adminCopy.shadowPassages.errors.localOff
          : tab.active
            ? playerCopy.edit.errors.running
            : null,
      };
      let segments: PlayerSegment[] = [];
      if (tab.audio && tab.audioState !== "missing" && tab.audioState !== "invalid") {
        const speakers = local.data.scriptData?.speakers ?? local.data.brief?.speakers ?? [];
        const annotated = tab.annotations !== null && usableForPreview(tab.annotationState);
        segments = annotated
          ? annotatedSegments(tab.audio.lines, speakers, tab.annotations!)
          : localSegments(tab.audio.lines, speakers);
      }
      const savedPassages = validateShadowPassageIds(segments, rawSaved);
      return {
        kind: "ok",
        slug,
        title: local.data.title ?? slug,
        source: "local",
        hasOther,
        dbStatus,
        segments,
        savedPassages,
        base,
        version: null,
        edit,
      };
    }

    if (stored.lesson) {
      const parsed = segmentsFromPayload(stored.content?.payload);
      const segments = parsed?.segments ?? [];
      const rawSaved = extractShadowPassages(stored.content?.payload);
      const savedPassages = validateShadowPassageIds(segments, rawSaved);
      return {
        kind: "ok",
        slug,
        title: stored.lesson.title,
        source: "db",
        hasOther,
        dbStatus,
        segments,
        savedPassages,
        base: String(stored.lesson.version),
        version: stored.lesson.version,
        edit: {
          canSave: segments.length > 0,
          reason: null,
        },
      };
    }

    return { kind: "not-found" };
  } catch {
    return { kind: "error" };
  }
}

export async function getAdminReminderStatsToday() {
  const admin = await requireAdmin("/admin/dashboard");
  try {
    const row = await withUser(admin, db => db.one<{ total_sent: number; push_sent: number; email_sent: number }>(
      "select total_sent, push_sent, email_sent from public.admin_reminder_stats_today($1)",
      ["Asia/Ho_Chi_Minh"],
    ));
    return row && { email: admin.email, totalSent: row.total_sent, pushSent: row.push_sent, emailSent: row.email_sent };
  } catch { return null; }
}
