export function parseVocabBody(text: string): { slug: string; version: number; term: string; saved: boolean } | null {
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const b = value as Record<string, unknown>;
    if (Object.keys(b).length !== 4 || typeof b.slug !== "string" || b.slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(b.slug) || typeof b.version !== "number" || !Number.isSafeInteger(b.version) || b.version < 1 || typeof b.term !== "string" || /[\u0000-\u001f\u007f]/.test(b.term) || typeof b.saved !== "boolean") return null;
    const term = b.term.trim();
    if (!term || term.length > 60) return null;
    return { slug: b.slug, version: b.version, term, saved: b.saved };
  } catch { return null; }
}
