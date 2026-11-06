"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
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

async function mutate(call: () => PromiseLike<{ error: { code?: string; message?: string } | null }>): Promise<ReviewActionState> {
  try {
    const { error } = await call();
    if (error) return { status: "error", error: reviewErrorMessage(error) };
    revalidatePath("/admin", "layout");
    return { status: "saved" };
  } catch { return { status: "error", error: adminCopy.review.errors.unknown }; }
}

export async function saveReview(_prev: ReviewActionState, form: FormData): Promise<ReviewActionState> {
  await requireAdmin(adminPath(form));
  const id = lessonId(form);
  const currentVersion = version(form);
  const source = form.get("source") ?? "";
  const license = form.get("license") ?? "";
  if (!id || !currentVersion || typeof source !== "string" || typeof license !== "string" ||
    (source !== "" && !SOURCES.some((value) => value === source)) ||
    (license !== "" && !LICENSES.some((value) => value === license))) return invalid;
  const items = Object.fromEntries(CHECKLIST_KEYS.map((key) => [key, form.get(key) === "on"])) as ReviewItems;
  return mutate(async () => {
    const client = await createServerSupabaseClient();
    return client.rpc("save_lesson_review", { p_lesson_id: id, p_version: currentVersion, p_items: items, p_source: source, p_license: license });
  });
}

export async function publishLesson(_prev: ReviewActionState, form: FormData): Promise<ReviewActionState> {
  await requireAdmin(adminPath(form));
  const id = lessonId(form);
  const currentVersion = version(form);
  if (!id || !currentVersion) return invalid;
  return mutate(async () => {
    const client = await createServerSupabaseClient();
    return client.rpc("publish_lesson", { p_lesson_id: id, p_version: currentVersion });
  });
}

export async function archiveLesson(_prev: ReviewActionState, form: FormData): Promise<ReviewActionState> {
  await requireAdmin(adminPath(form));
  const id = lessonId(form);
  if (!id) return invalid;
  return mutate(async () => {
    const client = await createServerSupabaseClient();
    return client.rpc("archive_lesson", { p_lesson_id: id });
  });
}
