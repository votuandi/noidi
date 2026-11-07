/**
 * Gốc URL dùng trong link đăng nhập và redirect_uri của Google.
 * Có APP_URL thì luôn dùng APP_URL (chặn giả Host/Origin để đánh cắp link đăng nhập). Thiếu APP_URL chỉ được ở
 * môi trường không phải production, khi đó lấy theo request.
 */
export function resolveAppOrigin(requestOrigin: string | null, env: { APP_URL?: string; NODE_ENV?: string } = process.env): string | null {
  const parse = (raw: string | null | undefined) => {
    if (!raw) return null;
    try {
      const url = new URL(raw);
      return url.protocol === "http:" || url.protocol === "https:" ? url.origin : null;
    } catch {
      return null;
    }
  };
  if (env.APP_URL) return parse(env.APP_URL);
  return env.NODE_ENV === "production" ? null : parse(requestOrigin);
}
