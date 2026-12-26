import nodemailer from "nodemailer";
type Reminder = {
  appOrigin: string;
  lesson: { slug: string; title: string } | null;
  dailyGoalMinutes: number;
  todayMinutes: number;
  streakDays: number;
};
const escapeHtml = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function lessonPath(lesson: Reminder["lesson"]) {
  return lesson
    ? "/lesson/" + encodeURIComponent(lesson.slug) + "/learn"
    : "/library";
}
export function buildReminderEmail({
  appOrigin,
  lesson,
  dailyGoalMinutes,
  todayMinutes,
  streakDays,
}: Reminder) {
  const url = new URL(lessonPath(lesson), appOrigin).href;
  const title = lesson?.title ?? "Chọn bài trong thư viện";
  const message = `Hôm nay bạn đã học ${todayMinutes}/${dailyGoalMinutes} phút. Chuỗi hiện tại của bạn là ${streakDays} ngày.`;
  return {
    subject: "Đến giờ luyện tiếng Anh cùng NóiĐi",
    text: `${message}\n${title}\n${url}`,
    html: `<p>${escapeHtml(message)}</p><a href="${escapeHtml(url)}">${escapeHtml(title)}</a>`,
  };
}
export async function sendReminderEmail(to: string, params: Reminder) {
  const url = process.env.SMTP_URL;
  if (!url) throw new Error("Missing SMTP_URL");
  await nodemailer
    .createTransport(url)
    .sendMail({
      from: process.env.EMAIL_FROM || "NóiĐi <no-reply@noidi.local>",
      to,
      ...buildReminderEmail(params),
    });
}
