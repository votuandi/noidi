export function knownKey(slug: string): string { return `noidi.vocab.known.${slug}`; }
export function readKnown(slug: string): Set<string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(knownKey(slug)) ?? "null");
    return Array.isArray(value) && value.length <= 10 && value.every(x => typeof x === "string") ? new Set(value) : new Set();
  } catch { return new Set(); }
}
export function writeKnown(slug: string, terms: ReadonlySet<string>): void {
  try { localStorage.setItem(knownKey(slug), JSON.stringify([...terms].slice(0, 10))); } catch { /* Storage không khả dụng vẫn học được. */ }
}
