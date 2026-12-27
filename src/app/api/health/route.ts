import { getPool } from "../../../lib/db";

const HEADERS = { "Cache-Control": "no-store" };

/** Trạng thái công khai của bản đang chạy: kết nối Postgres, môi trường và release. Không lộ chi tiết lỗi. */
export async function GET(request: Request): Promise<Response> {
  // Đọc header (bỏ qua giá trị) để Next không dựng sẵn câu trả lời lúc build.
  request.headers.get("x-health-probe");
  const env = process.env.NEXT_PUBLIC_APP_ENV?.trim() || null;
  const release = process.env.NEXT_PUBLIC_APP_RELEASE?.trim() || null;
  try {
    await getPool().query("select 1");
    return Response.json({ ok: true, db: "ok", env, release }, { status: 200, headers: HEADERS });
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
        ? error.code
        : "unknown";
    console.error("health_db_error", { code });
    return Response.json({ ok: false, db: "error", env, release }, { status: 503, headers: HEADERS });
  }
}
