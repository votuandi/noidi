export type LearnerState = { kind: "new" } | { kind: "in-progress" } | { kind: "done"; score: number | null };
export function learnerStates(
  progress: { lesson_id: string; completed_at: string | null }[],
  attempts: { lesson_id: string; score: number }[],
): Map<string, LearnerState> {
  const scores = new Map<string, number>();
  for (const attempt of attempts) scores.set(attempt.lesson_id, Math.max(scores.get(attempt.lesson_id) ?? -Infinity, attempt.score));
  const states = new Map<string, LearnerState>();
  for (const p of progress) {
    if (p.completed_at) states.set(p.lesson_id, { kind: "done", score: scores.has(p.lesson_id) ? Math.round(scores.get(p.lesson_id)!) : null });
    else if (states.get(p.lesson_id)?.kind !== "done") states.set(p.lesson_id, { kind: "in-progress" });
  }
  return states;
}
export const stateOf = (map: Map<string, LearnerState>, id: string): LearnerState => map.get(id) ?? { kind: "new" };
