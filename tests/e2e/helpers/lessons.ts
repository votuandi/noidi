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

async function userIdByEmail(email: string): Promise<string> {
  const client = serviceClient();
  for (let page = 1; ; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const user = data.users.find(candidate => candidate.email?.toLowerCase() === email.toLowerCase());
    if (user) return user.id;
    if (data.users.length < 200) throw new Error(`Không có người dùng ${email}`);
  }
}
async function lessonId(slug: string): Promise<string> {
  const { data, error } = await serviceClient().from("lesson").select("id").eq("slug", slug).single();
  if (error) throw error;
  return data.id;
}
// Ghi tiến độ và điểm cho người học (chỉ dùng trong e2e, bằng khóa secret).
export async function setLearnerProgress(email: string, slug: string, progress: { completed: boolean; scores?: number[] }): Promise<void> {
  const client = serviceClient();
  const [userId, id] = await Promise.all([userIdByEmail(email), lessonId(slug)]);
  const { error } = await client.from("lesson_progress").upsert({
    user_id: userId, lesson_id: id, step: progress.completed ? "shadowing" : "listen",
    completed_at: progress.completed ? new Date().toISOString() : null,
  });
  if (error) throw error;
  if (progress.scores?.length) {
    const { error: attemptError } = await client.from("test_attempt").insert(progress.scores.map(score => ({
      user_id: userId, lesson_id: id, type: "mcq", answers: [], score,
    })));
    if (attemptError) throw attemptError;
  }
}
