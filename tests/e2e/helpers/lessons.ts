import { createClient } from "@supabase/supabase-js";

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Thiếu cấu hình Supabase cho E2E.");
  return createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}
export async function setLessonStatus(slug: string, status: "draft" | "published" | "archived"): Promise<void> {
  const { data, error } = await serviceClient().from("lesson").update({ status }).eq("slug", slug).select("id").single();
  if (error) throw error;
  if (!data) throw new Error(`Không có bài ${slug}`);
}
export async function insertPerfLessons(n: number): Promise<void> {
  const lessons = Array.from({ length: n }, (_, i) => {
    const slug = `perf-lesson-${String(i + 1).padStart(3, "0")}`;
    return {
      slug, title: `Bài đo hiệu năng ${i + 1}`, situation: "Trao đổi tiến độ công việc với đồng nghiệp.",
      topic: i % 2 ? "calls" : "meetings", cefr: ["A2", "B1", "B2"][i % 3],
      accent: i % 2 ? "en-IN" : "en-US", duration_ms: 30_000 + (i % 15) * 10_000, wpm: 140,
      media: { audio: `${slug}/v1/audio.m4a`, video: null },
      source: "original-tts", license: "owned", status: "published", version: 1,
    };
  });
  const { error } = await serviceClient().from("lesson").insert(lessons);
  if (error) throw error;
}
export async function deletePerfLessons(): Promise<void> {
  const { error } = await serviceClient().from("lesson").delete().like("slug", "perf-lesson-%");
  if (error) throw error;
}
