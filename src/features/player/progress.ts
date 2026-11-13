export function parseProgressBody(text: string): { slug: string; positionMs: number; version: number; pass: 1 | 2 | 3 } | null {
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const body = value as Record<string, unknown>;
    if (Object.keys(body).length !== 4 || typeof body.slug !== "string" || body.slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(body.slug) || typeof body.positionMs !== "number" || !Number.isSafeInteger(body.positionMs) || body.positionMs < 0 || typeof body.version !== "number" || !Number.isSafeInteger(body.version) || body.version < 1 || ![1, 2, 3].includes(body.pass as number)) return null;
    return { slug: body.slug, positionMs: body.positionMs, version: body.version, pass: body.pass as 1 | 2 | 3 };
  } catch { return null; }
}
