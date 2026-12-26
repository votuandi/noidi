import { resolveAppOrigin } from "../auth/origin";

/** Chặn CSRF: header Origin phải đúng gốc của app; thiếu cấu hình ở production → false (fail-closed). */
export function isSameOriginRequest(request: Request): boolean {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  return expected !== null && request.headers.get("origin") === expected;
}
