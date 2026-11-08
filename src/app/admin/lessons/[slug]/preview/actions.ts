"use server";
import { refresh } from "next/cache";
import { validateLesson } from "@noidi/lesson-schema";
import { requireAdmin } from "@/lib/auth/session";
import { pgError, withUser } from "@/lib/db";
import { adminCopy } from "../../../../../content/admin";
import { playerCopy } from "../../../../../content/player";
import { pipelineEnabled } from "../../../../../features/admin/pipeline/flag";
import { contentRoot, runPipeline } from "../../../../../features/admin/pipeline/run";
import { applyTranscriptEdits, parseSaveTranscriptInput } from "../../../../../features/player/transcript-edit";
export type SaveTranscriptResult = { ok: true; source: "local" } | { ok: true; source: "db"; version: number } | { ok: false; error: string };
export async function saveTranscript(input: unknown): Promise<SaveTranscriptResult> {
  const user = await requireAdmin("/admin/lessons");
  const errors = playerCopy.edit.errors;
  const parsed = parseSaveTranscriptInput(input);
  if (!parsed) return { ok: false, error: errors.shape };
  const { slug, source, base, segments } = parsed;
  if (source === "local") {
    if (!pipelineEnabled()) return { ok: false, error: errors.localOff };
    const result = await runPipeline(["transcript-save", slug, "--input", "-", "--root", contentRoot(), "--json"], { createdAt: base, segments });
    if (!result.ok) return { ok: false, error: result.error };
    refresh();
    return { ok: true, source: "local" };
  }
  const version = Number(base);
  if (!/^[1-9][0-9]*$/.test(base) || !Number.isSafeInteger(version)) return { ok: false, error: errors.shape };
  try {
    const result = await withUser(user, async db => {
      const lesson = await db.one<{ id: string }>("select id from public.lesson where slug = $1", [slug]);
      if (!lesson) return { ok: false as const, error: errors.stale };
      const content = await db.one<{ payload: unknown }>("select payload from public.lesson_content where lesson_id = $1 and version = $2", [lesson.id, version]);
      if (!content) return { ok: false as const, error: errors.stale };
      const applied = applyTranscriptEdits(content.payload, segments);
      if (!applied.ok) return applied;
      if (!validateLesson(applied.payload).ok) return { ok: false as const, error: errors.shape };
      const saved = await db.one<{ version: number }>("select public.save_lesson_content($1, $2, $3::jsonb) as version", [lesson.id, version, JSON.stringify(applied.payload)]);
      return saved ? { ok: true as const, source: "db" as const, version: saved.version } : { ok: false as const, error: errors.shape };
    });
    if (result.ok) refresh();
    return result;
  } catch (error) {
    const pg = pgError(error);
    // Lỗi nghiệp vụ của RPC (P0001) khác stale → dữ liệu sửa; lỗi kết nối/khác → báo DB.
    return { ok: false, error: pg.code === "P0001" ? pg.message === "stale_version" ? errors.stale : errors.shape : adminCopy.databaseError };
  }
}
