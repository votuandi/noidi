import { NextResponse, type NextRequest } from "next/server";
import { isSessionToken, SESSION_COOKIE, sessionCookieOptions } from "./cookie";

/**
 * Kiểm tra lạc quan ở proxy: chỉ xem có cookie phiên đúng dạng (không gọi DB). Phiên thật được kiểm ở DAL
 * (getCurrentUser). Có cookie thì gia hạn tuổi cookie (phiên trượt); với `requireSession`, chưa có thì về /login.
 */
export function updateSession(request: NextRequest, { requireSession = true }: { requireSession?: boolean } = {}): NextResponse {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (isSessionToken(token)) {
    const response = NextResponse.next({ request });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    return response;
  }
  if (!requireSession) return NextResponse.next({ request });
  const next = encodeURIComponent(request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(new URL(`/login?next=${next}`, request.url));
}
