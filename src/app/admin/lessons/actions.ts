"use server";

import { lstat, readFile } from "node:fs/promises";
import path from "node:path";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/session";
import { isValidSlug, readLesson } from "../../../features/admin/content-dir";
import { adminCopy } from "../../../content/admin";
import { pipelineEnabled } from "../../../features/admin/pipeline/flag";
import { contentRoot, EFFORTS, getPipelineOptions, getVoiceOptions, isCreatableSlug, MODEL_PATTERN, VOICE_PATTERN, runPipeline } from "../../../features/admin/pipeline/run";
import { startScriptRun, startAudioRun, startAnnotateRun, startTestsRun } from "../../../features/admin/pipeline/runs";
import type { ActionState, BriefInput, Report, ScriptEdits } from "../../../features/admin/pipeline/types";

import { uploadLessonDraft } from "../../../features/admin/publish";
import { TESTS_PARTS, type TestsPart } from "../../../features/admin/tests-state";

const text = (form: FormData, key: string) => typeof form.get(key) === "string" ? form.get(key) as string : "";
const texts = (form: FormData, key: string) => form.getAll(key).filter((v): v is string => typeof v === "string");
const errorState = (error: string): ActionState => ({ status: "error", error });
function gate(slug: string, create = false): ActionState | null {
  if (!pipelineEnabled()) return errorState("Chỉ chạy được ở máy local.");
  if (!(create ? isCreatableSlug(slug) : isValidSlug(slug))) return errorState("Slug không hợp lệ.");
  return null;
}
const unexpected = () => errorState("Không chạy được pipeline. Thử lại trong terminal để xem lỗi.");

export async function saveBrief(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin("/admin/lessons");
  const slug = text(form, "slug"), create = text(form, "mode") === "create";
  const blocked = gate(slug, create);
  if (blocked) return blocked;
  const values: Record<string, string | string[]> = {};
  for (const [key, value] of form) {
    if (!key.startsWith("$ACTION_") && typeof value === "string") values[key] = value;
  }
  values.focus = texts(form, "focus");
  const count = text(form, "form") === "monologue" ? 1 : Number(text(form, "speakerCount"));
  const brief: BriefInput = {
    title: text(form, "title"), topic: text(form, "topic"), situation: text(form, "situation"),
    cefr: text(form, "cefr") as BriefInput["cefr"], form: text(form, "form") as BriefInput["form"],
    speakers: Array.from({ length: Number.isInteger(count) && count >= 1 && count <= 3 ? count : 0 }, (_, i) => ({
      name: text(form, `speakers.${i}.name`), accent: text(form, `speakers.${i}.accent`), role: text(form, `speakers.${i}.role`),
    })), focus: texts(form, "focus"), notes: text(form, "notes"),
    ...(text(form, "wpm") ? { wpm: Number(text(form, "wpm")) } : {}),
  };
  try {
    const result = await runPipeline<{ slug: string }>(["brief", slug, "--input", "-", ...(create ? [] : ["--update"]), "--root", contentRoot()], brief);
    if (!result.ok) return { status: "error", error: result.error, fieldErrors: result.fieldErrors, values };
  } catch { return { ...unexpected(), values }; }
  if (create) redirect(`/admin/lessons/${slug}/script`);
  refresh();
  return { status: "saved" };
}

export async function startScript(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin("/admin/lessons");
  const slug = text(form, "slug"), blocked = gate(slug);
  if (blocked) return blocked;
  const provider = text(form, "provider"), model = text(form, "model"), effort = text(form, "effort");
  if (!MODEL_PATTERN.test(model)) return errorState("Model không hợp lệ.");
  if (!EFFORTS.some((item) => item === effort)) return errorState("Mức effort không hợp lệ.");
  try {
    const options = await getPipelineOptions();
    if (!options.ok) return errorState(options.error);
    if (!options.providers.some((item) => item.name === provider && item.hasKey)) return errorState("Nhà cung cấp không hợp lệ hoặc chưa có khóa.");
    const result = await startScriptRun(contentRoot(), slug, { provider, model, effort, force: text(form, "force") === "1" });
    if (!result.ok) return errorState(result.error);
  } catch { return unexpected(); }
  refresh();
  return { status: "saved" };
}

export async function saveScript(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin("/admin/lessons");
  const slug = text(form, "slug"), blocked = gate(slug);
  if (blocked) return blocked;
  const terms = texts(form, "vocabTerm"), refs = texts(form, "vocabLine");
  const edits: ScriptEdits = {
    lines: texts(form, "lineIds").map((id) => ({ id, speaker: text(form, `speaker:${id}`), text: text(form, `line:${id}`) })),
    vocab: terms.map((term, i) => ({ term, lineId: refs[i] ?? "" })), keyPoints: texts(form, "keyPoint"),
  };
  try {
    const result = await runPipeline<{ report: Report }>(["save", slug, "--input", "-", "--root", contentRoot()], edits);
    if (!result.ok) return { status: "error", error: result.error, report: result.report };
    refresh();
    return { status: "saved", report: result.report };
  } catch { return unexpected(); }
}

export async function approveScript(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireAdmin("/admin/lessons");
  const slug = text(form, "slug"), blocked = gate(slug);
  if (blocked) return blocked;
  const reason = text(form, "reason").trim();
  if (reason.length > 300) return errorState("Lý do tối đa 300 ký tự.");
  try {
    const result = await runPipeline<{ report: Report }>(["approve", slug, "--json", "--by", user.email,
      ...(reason ? ["--accept-warnings", reason] : []), "--root", contentRoot()]);
    if (!result.ok) return { status: "error", error: result.error, report: result.report };
    refresh();
    return { status: "saved", report: result.report };
  } catch { return unexpected(); }
}

export async function startAudio(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin("/admin/lessons");
  const slug = text(form, "slug"), blocked = gate(slug);
  if (blocked) return blocked;
  try {
    const options = await getVoiceOptions();
    if (!options.ok) return errorState(options.error);
    const provider = text(form, "provider");
    if (!options.providers.some((p) => p.name === provider && p.hasKey)) return errorState("Nhà cung cấp không hợp lệ hoặc chưa có khóa.");
    const ids = texts(form, "speakerIds");
    if (ids.length < 1 || ids.length > 3 || new Set(ids).size !== ids.length || !ids.every((id) => /^[A-C]$/.test(id))) return errorState("Người nói không hợp lệ.");
    const voices: Record<string, string> = {};
    const catalog = Object.values(options.voices).flat();
    for (const id of ids) {
      const voice = text(form, `voice:${id}`);
      if (!VOICE_PATTERN.test(voice) || !catalog.some((v) => v.id === voice)) return errorState("Giọng không hợp lệ.");
      voices[id] = voice;
    }
    const turnPauseMs = Number(text(form, "turnPauseMs")), ratePct = Number(text(form, "ratePct"));
    const [lo, hi] = options.defaults.pauseRange;
    if (!Number.isInteger(turnPauseMs) || turnPauseMs < lo || turnPauseMs > hi) return errorState("Khoảng nghỉ phải từ 100 đến 2000 ms.");
    if (!text(form, "ratePct").trim() || !options.defaults.rates.includes(ratePct)) return errorState("Tốc độ đọc không hợp lệ.");
    // CLI thoát mã 3 trước khi nhận khóa; kiểm ở đây để khóa web không nằm lại khi kịch bản chưa duyệt.
    const lesson = await readLesson(contentRoot(), slug);
    if (lesson.kind !== "ok" || lesson.data.script !== "approved") return errorState(adminCopy.audioTab.locked);
    const result = await startAudioRun(contentRoot(), slug, { provider, voices, turnPauseMs, ratePct, force: text(form, "force") === "1" });
    if (!result.ok) return errorState(result.error);
  } catch { return unexpected(); }
  refresh();
  return { status: "saved" };
}

export async function previewVoice(input: { slug: string; speaker: string; voice: string; provider: string; ratePct: number }): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  await requireAdmin("/admin/lessons");
  const blocked = gate(typeof input?.slug === "string" ? input.slug : "");
  if (blocked) return { ok: false, error: blocked.error! };
  try {
    const options = await getVoiceOptions();
    if (!options.ok) return options;
    const { slug, speaker, voice, provider, ratePct } = input;
    if (!options.providers.some((p) => p.name === provider && p.hasKey)) return { ok: false, error: "Nhà cung cấp không hợp lệ hoặc chưa có khóa." };
    if (typeof speaker !== "string" || !/^[A-C]$/.test(speaker)) return { ok: false, error: "Người nói không hợp lệ." };
    if (typeof voice !== "string" || !VOICE_PATTERN.test(voice) || !Object.values(options.voices).flat().some((v) => v.id === voice)) return { ok: false, error: "Giọng không hợp lệ." };
    if (!options.defaults.rates.includes(ratePct)) return { ok: false, error: "Tốc độ đọc không hợp lệ." };
    const result = await runPipeline<{ file: string }>(["voice-preview", slug, "--speaker", speaker, "--voice", voice,
      "--rate", String(ratePct), "--provider", provider, "--root", contentRoot(), "--json"]);
    if (!result.ok) return result;
    if (typeof result.file !== "string" || !/^preview-[0-9a-f]{16}\.wav$/.test(result.file)) return { ok: false, error: unexpected().error! };
    return { ok: true, url: `/admin/lessons/${slug}/audio/file/${result.file}` };
  } catch { return { ok: false, error: unexpected().error! }; }
}

export async function approveAudio(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireAdmin("/admin/lessons");
  const slug = text(form, "slug"), blocked = gate(slug);
  if (blocked) return blocked;
  if (![0, 1, 2].every((i) => text(form, `check${i}`) === "1")) return errorState("Đánh dấu đủ 3 mục kiểm tra nghe trước khi duyệt.");
  const reason = text(form, "reason").trim();
  if (reason.length > 300) return errorState("Lý do tối đa 300 ký tự.");
  try {
    const result = await runPipeline<object>(["audio-approve", slug, "--json", "--by", user.email,
      ...(reason ? ["--accept-warnings", reason] : []), "--root", contentRoot()]);
    if (!result.ok) return errorState(result.error);
  } catch { return unexpected(); }
  refresh();
  return { status: "saved" };
}

export async function startAnnotate(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin("/admin/lessons");
  const slug = text(form, "slug"), blocked = gate(slug);
  if (blocked) return blocked;
  const provider = text(form, "provider"), model = text(form, "model"), effort = text(form, "effort");
  if (!MODEL_PATTERN.test(model)) return errorState("Model không hợp lệ.");
  if (!EFFORTS.some((item) => item === effort)) return errorState("Mức effort không hợp lệ.");
  try {
    const options = await getPipelineOptions();
    if (!options.ok) return errorState(options.error);
    if (!options.providers.some((item) => item.name === provider && item.hasKey)) return errorState("Nhà cung cấp không hợp lệ hoặc chưa có khóa.");
    const lesson = await readLesson(contentRoot(), slug);
    if (lesson.kind !== "ok" || lesson.data.audio !== "approved") return errorState(adminCopy.captionsTab.locked);
    const result = await startAnnotateRun(contentRoot(), slug, { provider, model, effort, overwriteManual: text(form, "overwrite") === "1" });
    if (!result.ok) return errorState(result.error);
  } catch { return unexpected(); }
  refresh();
  return { status: "saved" };
}

export async function saveAnnotations(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin("/admin/lessons");
  const slug = text(form, "slug"), blocked = gate(slug);
  if (blocked) return blocked;
  const ids = texts(form, "segmentIds");
  const counts = ids.map((id) => Number(text(form, `wordCount:${id}`)));
  if (counts.some((n) => !Number.isInteger(n) || n < 1 || n > 200)) return errorState("Dữ liệu chú thích không hợp lệ.");
  const terms = texts(form, "vocabTerm"), ipas = texts(form, "vocabIpa"), meanings = texts(form, "vocabVi"), refs = texts(form, "vocabSegment");
  const edits = {
    segments: ids.map((id, j) => ({ id, vi: text(form, `vi:${id}`).replace(/\s+/g, " ").trim(), words: Array.from({ length: counts[j] }, (_, i) => ({
      ipa: text(form, `ipa:${id}:${i}`), weak: text(form, `weak:${id}:${i}`) === "1", linkNext: text(form, `link:${id}:${i}`) === "1", confirmed: text(form, `confirm:${id}:${i}`) === "1",
    })) })),
    vocab: terms.map((term, i) => ({ term, ipa: ipas[i] ?? "", vi: meanings[i] ?? "", segmentId: refs[i] ?? "" })),
  };
  try {
    const result = await runPipeline<object>(["annotate-save", slug, "--input", "-", "--json", "--root", contentRoot()], edits);
    if (!result.ok) return errorState(result.error);
    refresh();
    return { status: "saved" };
  } catch { return unexpected(); }
}

export async function approveAnnotations(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireAdmin("/admin/lessons");
  const slug = text(form, "slug"), blocked = gate(slug);
  if (blocked) return blocked;
  if (![0, 1, 2].every((i) => text(form, `check${i}`) === "1")) return errorState("Đánh dấu đủ 3 mục kiểm tra trước khi duyệt.");
  try {
    const result = await runPipeline<object>(["annotate-approve", slug, "--json", "--by", user.email, "--root", contentRoot()]);
    if (!result.ok) return { status: "error", error: result.error, issues: result.issues };
    refresh();
    return { status: "saved" };
  } catch { return unexpected(); }
}

export async function startTests(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin("/admin/lessons");
  const slug = text(form, "slug"), blocked = gate(slug);
  if (blocked) return blocked;
  const provider = text(form, "provider"), model = text(form, "model"), effort = text(form, "effort"), part = text(form, "part");
  if (part && !TESTS_PARTS.some((p) => p === part)) return errorState("Phần bài test không hợp lệ.");
  if (!MODEL_PATTERN.test(model)) return errorState("Model không hợp lệ.");
  if (!EFFORTS.some((p) => p === effort)) return errorState("Mức effort không hợp lệ.");
  try {
    const options = await getPipelineOptions();
    if (!options.ok) return errorState(options.error);
    if (!options.providers.some((p) => p.name === provider && p.hasKey)) return errorState("Nhà cung cấp không hợp lệ hoặc chưa có khóa.");
    const lesson = await readLesson(contentRoot(), slug);
    if (lesson.kind !== "ok" || lesson.data.captions !== "approved") return errorState("Duyệt chú thích trước khi sinh bài test.");
    const result = await startTestsRun(contentRoot(), slug, { provider, model, effort, part: part ? part as TestsPart : null, overwriteManual: text(form, "overwrite") === "1" });
    if (!result.ok) return errorState(result.error);
  } catch { return unexpected(); }
  refresh();
  return { status: "saved" };
}

export async function saveTests(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin("/admin/lessons");
  const slug = text(form, "slug"), blocked = gate(slug);
  if (blocked) return blocked;
  let edits: unknown;
  try {
    const payload = text(form, "payload");
    if (Buffer.byteLength(payload, "utf8") > 100 * 1024) return errorState("Dữ liệu bài test không hợp lệ.");
    edits = JSON.parse(payload);
  } catch { return errorState("Dữ liệu bài test không hợp lệ."); }
  try {
    const result = await runPipeline<object>(["tests-save", slug, "--input", "-", "--json", "--root", contentRoot()], edits);
    if (!result.ok) return errorState(result.error);
  } catch { return unexpected(); }
  refresh();
  return { status: "saved" };
}

export async function uploadDraft(_prev: ActionState, form: FormData): Promise<ActionState & { version?: number }> {
  const user = await requireAdmin("/admin/lessons");
  const slug = text(form, "slug"), blocked = gate(slug);
  if (blocked) return blocked;
  try {
    const packaged = await runPipeline<{ lesson: unknown }>(["package", slug, "--json", "--root", contentRoot()]);
    if (!packaged.ok) return { status: "error", error: packaged.error, issues: packaged.issues };
    const file = path.join(contentRoot(), slug, "audio", "audio.m4a");
    if (!(await lstat(file).catch(() => null))?.isFile()) return errorState("File audio không hợp lệ.");
    const media = packaged.lesson && typeof packaged.lesson === "object"
      ? (packaged.lesson as { media?: { video?: unknown } }).media
      : undefined;
    const videoFile = typeof media?.video === "string" ? media.video : null;
    let videoBytes: Uint8Array | null = null;
    if (videoFile) {
      if (!/^[a-z0-9._-]+\.mp4$/.test(videoFile)) return errorState("File video không hợp lệ.");
      const videoPath = path.join(contentRoot(), slug, "audio", videoFile);
      if (!(await lstat(videoPath).catch(() => null))?.isFile()) return errorState("Thiếu file video để đưa lên.");
      videoBytes = new Uint8Array(await readFile(videoPath));
    }
    const result = await uploadLessonDraft(slug, packaged.lesson, new Uint8Array(await readFile(file)), { id: user.id, email: user.email ?? "" }, videoBytes);
    if (!result.ok) return errorState(result.error);
    revalidatePath("/admin/lessons");
    refresh();
    return { status: "saved", version: result.version };
  } catch { return unexpected(); }
}
