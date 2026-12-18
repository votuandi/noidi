export type OriginEnv = {
  APP_URL?: string;
  NODE_ENV?: string;
  VERCEL_ENV?: string;
  VERCEL_BRANCH_URL?: string;
  VERCEL_URL?: string;
};

function parseHttpOrigin(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

function parseVercelOrigin(raw: string | null | undefined): string | null {
  if (!raw || /\s/.test(raw) || raw.includes("@")) return null;
  const candidate = raw.includes("://") ? raw : `https://${raw}`;
  if (!raw.includes("://") && /[/:?#]/.test(raw)) return null;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:") return null;
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.pathname !== "/" && url.pathname !== "") return null;
    if (!url.hostname) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Gốc URL dùng trong link đăng nhập, redirect_uri của Google và kiểm tra CSRF Origin.
 * - Có APP_URL: luôn dùng APP_URL (chặn giả Host/Origin).
 * - Thiếu APP_URL ở Vercel Preview (VERCEL_ENV=preview): chỉ nhận VERCEL_BRANCH_URL / VERCEL_URL (https).
 * - Thiếu APP_URL ở production: trả null (fail-closed).
 * - Môi trường dev/test local: lấy theo requestOrigin.
 */
export function resolveAppOrigin(requestOrigin: string | null, env: OriginEnv = process.env): string | null {
  if (env.APP_URL) return parseHttpOrigin(env.APP_URL);
  if (env.VERCEL_ENV === "preview") {
    const allowed = [parseVercelOrigin(env.VERCEL_BRANCH_URL), parseVercelOrigin(env.VERCEL_URL)].filter(
      (origin): origin is string => origin !== null,
    );
    if (allowed.length === 0) return null;
    const req = parseHttpOrigin(requestOrigin);
    if (req && allowed.includes(req)) return req;
    return allowed[0];
  }
  return env.NODE_ENV === "production" ? null : parseHttpOrigin(requestOrigin);
}
