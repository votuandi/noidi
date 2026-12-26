/** Mã lỗi ngắn để ghi nhật ký. Không dùng nguyên message: lỗi của fs chứa đường dẫn có user_id. */
export function errorCode(error: unknown): string {
  if (error && typeof error === "object") {
    const { code, message } = error as { code?: unknown; message?: unknown };
    if (typeof code === "string") return code;
    const http = typeof message === "string" ? /HTTP \d{3}/.exec(message) : null;
    if (http) return http[0];
  }
  return "unknown";
}
