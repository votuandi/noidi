/**
 * Tách địa chỉ IP client từ header request (ưu tiên x-real-ip, dự phòng phần tử đầu của x-forwarded-for).
 * Trả null nếu thiếu hoặc chứa ký tự không hợp lệ.
 */
export function extractClientIp(headerStore: Pick<Headers, "get">): string | null {
  const realIp = headerStore.get("x-real-ip")?.trim();
  const raw = realIp || headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
  if (raw.length < 1 || raw.length > 128) return null;
  if (!/^[0-9A-Za-z:.,%-]+$/.test(raw)) return null;
  return raw;
}
