import "server-only";
import { cache } from "react";
import { requireAdmin } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isValidSlug, listLessons, readLesson, resolveContentRoot } from "./content-dir";
import { parseMonitoringUrl } from "./monitoring-links";

type StatusCounts = Record<"draft" | "published" | "archived", number>;

export async function getLessonStatusCounts(): Promise<{ kind: "ok"; counts: StatusCounts } | { kind: "error" }> {
  await requireAdmin("/admin/dashboard");
  try {
    const client = await createServerSupabaseClient();
    const { data, error } = await client.from("lesson").select("status");
    if (error || !data) return { kind: "error" };
    const counts: StatusCounts = { draft: 0, published: 0, archived: 0 };
    for (const lesson of data) {
      if (lesson.status === "draft" || lesson.status === "published" || lesson.status === "archived") counts[lesson.status]++;
    }
    return { kind: "ok", counts };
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
