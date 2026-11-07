"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { pgError, withUser, type DbUser } from "@/lib/db";
import { adminCopy } from "../../../../content/admin";
import { isValidSlug } from "../../../../features/admin/content-dir";
import { CHECKLIST_KEYS, LICENSES, SOURCES, reviewErrorMessage, type ReviewActionState, type ReviewItems } from "../../../../features/admin/review";

const invalid: ReviewActionState = { status: "error", error: adminCopy.review.errors.invalid };

function adminPath(form: FormData): string {
  const slug = form.get("slug");
  return typeof slug === "string" && isValidSlug(slug) ? `/admin/lessons/system/${slug}` : "/admin/lessons";
}

function lessonId(form: FormData): string | null {
  const value = form.get("lessonId");
  return typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value) ? value : null;
}

function version(form: FormData): number | null {
  const raw = form.get("version");
  const value = typeof raw === "string" ? Number(raw) : NaN;
  return Number.isInteger(value) && value >= 1 ? value : null;
}

/** Gọi RPC thay mặt admin (RLS, role noidi_app); RPC tự kiểm is_admin() và ném mã lỗi ổn định. */
async function mutate(user: DbUser, sql: string, values: unknown[]): Promise<ReviewActionState> {
  try {
    await withUser(user, (db) => db.query(sql, values));
  } catch (error) {
    const pg = pgError(error);
    return { status: "error", error: pg.code ? reviewErrorMessage(pg) : adminCopy.review.errors.unknown };
  }
  revalidatePath("/admin", "layout");
  return { status: "saved" };
}

export async function saveReview(_prev: ReviewActionState, form: FormData): Promise<ReviewActionState> {
  const user = await requireAdmin(adminPath(form));
  const id = lessonId(form);
  const currentVersion = version(form);
  const source = form.get("source") ?? "";
  const license = form.get("license") ?? "";
  if (!id || !currentVersion || typeof source !== "string" || typeof license !== "string" ||
    (source !== "" && !SOURCES.some((value) => value === source)) ||
    (license !== "" && !LICENSES.some((value) => value === license))) return invalid;
  const items = Object.fromEntries(CHECKLIST_KEYS.map((key) => [key, form.get(key) === "on"])) as ReviewItems;
  return mutate(user, "select public.save_lesson_review($1, $2, $3::jsonb, $4, $5)", [id, currentVersion, JSON.stringify(items), source, license]);
}

export async function publishLesson(_prev: ReviewActionState, form: FormData): Promise<ReviewActionState> {
  const user = await requireAdmin(adminPath(form));
  const id = lessonId(form);
  const currentVersion = version(form);
  if (!id || !currentVersion) return invalid;
  return mutate(user, "select public.publish_lesson($1, $2)", [id, currentVersion]);
}

export async function archiveLesson(_prev: ReviewActionState, form: FormData): Promise<ReviewActionState> {
  const user = await requireAdmin(adminPath(form));
  const id = lessonId(form);
  if (!id) return invalid;
  return mutate(user, "select public.archive_lesson($1)", [id]);
}
