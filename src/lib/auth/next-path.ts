export const DEFAULT_NEXT_PATH = "/library";

export function safeNextPath(raw: unknown): string {
  if (typeof raw !== "string" || !raw || raw.length > 512) return DEFAULT_NEXT_PATH;
  try {
    let candidate = raw;
    if (!raw.startsWith("/")) {
      const absolute = new URL(raw);
      if (absolute.protocol !== "http:" && absolute.protocol !== "https:") return DEFAULT_NEXT_PATH;
      candidate = absolute.pathname + absolute.search;
    }
    const url = new URL(candidate, "http://noidi.invalid");
    const path = url.pathname + url.search;
    if (url.origin !== "http://noidi.invalid" || path.startsWith("//") || url.pathname.startsWith("/login") || url.pathname.startsWith("/auth/")) {
      return DEFAULT_NEXT_PATH;
    }
    return path;
  } catch {
    return DEFAULT_NEXT_PATH;
  }
}
