export function parseProgressBody(text: string): { slug: string; positionMs: number } | null {
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const body = value as Record<string, unknown>;
    if (Object.keys(body).length !== 2 || typeof body.slug !== "string" || body.slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(body.slug) || typeof body.positionMs !== "number" || !Number.isSafeInteger(body.positionMs) || body.positionMs < 0) return null;
    return { slug: body.slug, positionMs: body.positionMs };
  } catch { return null; }
}
