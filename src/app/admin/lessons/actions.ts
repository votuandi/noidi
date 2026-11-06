"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/session";
import { isValidSlug } from "../../../features/admin/content-dir";
import { pipelineEnabled } from "../../../features/admin/pipeline/flag";
import { contentRoot, EFFORTS, getPipelineOptions, isCreatableSlug, MODEL_PATTERN, runPipeline } from "../../../features/admin/pipeline/run";
import { startScriptRun } from "../../../features/admin/pipeline/runs";
import type { ActionState, BriefInput, Report, ScriptEdits } from "../../../features/admin/pipeline/types";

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
