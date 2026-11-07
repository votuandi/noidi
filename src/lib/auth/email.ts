import nodemailer, { type Transporter } from "nodemailer";

/** Thư đăng nhập (link + mã 6 số). Local: Mailpit của compose.yaml; production: SMTP của nhà cung cấp thư. */

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function loginEmail(link: string, code: string): { subject: string; html: string; text: string } {
  const href = escapeHtml(link);
  return {
    subject: "Đăng nhập NóiĐi",
    text: `Đăng nhập NóiĐi\n\nMở link sau để đăng nhập (dùng một lần, hết hạn sau 1 giờ):\n${link}\n\nHoặc nhập mã này trên trang đăng nhập: ${code}\n\nBạn không yêu cầu đăng nhập? Cứ bỏ qua thư này.\n`,
    html: `<!doctype html>
<html lang="vi">
  <body style="margin:0;padding:24px;background:#eaf1ff;font-family:Arial,Helvetica,sans-serif;color:#0a2259">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:24px">
      <tr>
        <td style="padding:32px">
          <h1 style="margin:0 0 16px;font-size:24px">Đăng nhập NóiĐi</h1>
          <p style="margin:0 0 24px;font-size:16px;line-height:1.5;color:#46567c">Bấm nút dưới đây để đăng nhập. Link và mã chỉ dùng được một lần, hết hạn sau 1 giờ.</p>
          <p style="margin:0 0 24px">
            <a href="${href}" style="display:inline-block;padding:14px 28px;border-radius:999px;background:#1857f0;color:#ffffff;font-weight:bold;text-decoration:none">Đăng nhập</a>
          </p>
          <p style="margin:0 0 8px;font-size:14px;color:#46567c">Hoặc nhập mã này trên trang đăng nhập:</p>
          <p style="margin:0 0 24px;font-size:32px;font-weight:bold;letter-spacing:8px">${code}</p>
          <p style="margin:0;font-size:13px;color:#46567c">Bạn không yêu cầu đăng nhập? Cứ bỏ qua thư này.</p>
        </td>
      </tr>
    </table>
  </body>
</html>
`,
  };
}

const globalForMail = globalThis as typeof globalThis & { __noidiMailer?: { url: string; transporter: Transporter } };

export function mailConfigured(): boolean {
  return Boolean(process.env.SMTP_URL);
}

export async function sendLoginEmail(to: string, link: string, code: string): Promise<void> {
  const url = process.env.SMTP_URL;
  if (!url) throw new Error("Thiếu SMTP_URL (xem .env.example)");
  if (globalForMail.__noidiMailer?.url !== url) {
    globalForMail.__noidiMailer = { url, transporter: nodemailer.createTransport(url) };
  }
  const message = loginEmail(link, code);
  await globalForMail.__noidiMailer.transporter.sendMail({
    from: process.env.EMAIL_FROM || "NóiĐi <no-reply@noidi.local>",
    to,
    ...message,
  });
}
