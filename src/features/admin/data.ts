import "server-only";
import { cache } from "react";
import { requireAdmin } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isValidSlug, listLessons, readLesson, resolveContentRoot } from "./content-dir";
import { summarizeLessonStatuses, type LessonStatusResult } from "./lesson-status";
import { parseMonitoringUrl } from "./monitoring-links";

export async function getLessonStatusCounts(): Promise<LessonStatusResult> {
  await requireAdmin("/admin/dashboard");
  try {
    const client = await createServerSupabaseClient();
    return summarizeLessonStatuses(await client.from("lesson").select("status"));
  } catch { return { kind: "error" }; }
}

export const listProductionLessons = cache(async () => {
  await requireAdmin("/admin/lessons");
  return listLessons(resolveContentRoot(process.env.NOIDI_CONTENT_DIR, process.cwd()));
});

export async function getProductionLesson(slug: string) {
  await requireAdmin(isValidSlug(slug) ? `/admin/lessons/${slug}` : "/admin/lessons");
  return readLesson(resolveContentRoot(process.env.NOIDI_CONTENT_DIR, process.cwd()), slug);
}

export async function getMonitoringLinks() {
  await requireAdmin("/admin/dashboard");
  return {
    posthog: parseMonitoringUrl(process.env.NOIDI_ADMIN_POSTHOG_URL),
    sentry: parseMonitoringUrl(process.env.NOIDI_ADMIN_SENTRY_URL),
  };
}
