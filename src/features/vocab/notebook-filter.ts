export type VocabNotebookItem = {
  id: string;
  term: string;
  ipa: string | null;
  meaningVi: string | null;
  meaningSource: "approved" | "auto_dict" | "auto_ai" | null;
  contextText: string | null;
  startMs: number | null;
  endMs: number | null;
  lessonId: string | null;
  lessonSlug: string | null;
  lessonTitle: string | null;
  audioUrl: string | null;
  lessonDurationMs: number | null;
  ease: number;
  intervalDays: number;
  dueAt: string; // ISO string
  createdAt: string; // ISO string
};

export type VocabStatusFilter = "all" | "due" | "scheduled";
export const REVIEW_BATCH_LIMIT = 20;

export function filterNotebookItems(items: readonly VocabNotebookItem[], options: {
  query: string; lessonId: string; status: VocabStatusFilter; now?: Date;
}) {
  const { lessonId, status, now = new Date() } = options;
  const query = options.query.trim().toLowerCase();
  return items.filter(item =>
    (lessonId === "all" || lessonId === item.lessonId) &&
    (status === "all" || (status === "due") === (Date.parse(item.dueAt) <= now.getTime())) &&
    (!query || [item.term, item.meaningVi, item.contextText].some(text => text?.toLowerCase().includes(query)))
  );
}

export function buildDueQueue(items: readonly VocabNotebookItem[], now = new Date(), limit = REVIEW_BATCH_LIMIT) {
  return items.filter(item => Date.parse(item.dueAt) <= now.getTime())
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt) || Date.parse(a.createdAt) - Date.parse(b.createdAt))
    .slice(0, Math.max(0, limit));
}

export function requeueAgainCard<T extends { id: string }>(queue: readonly T[], currentIndex: number): T[] {
  const next = [...queue];
  if (queue[currentIndex]) next.splice(currentIndex + 3, 0, queue[currentIndex]);
  return next;
}

export function splitHighlightParts(sentence: string, term: string) {
  const index = term ? sentence.toLowerCase().indexOf(term.toLowerCase()) : -1;
  if (index < 0) return [{ text: sentence, match: false }];
  return [
    { text: sentence.slice(0, index), match: false },
    { text: sentence.slice(index, index + term.length), match: true },
    { text: sentence.slice(index + term.length), match: false },
  ].filter(part => part.text);
}
