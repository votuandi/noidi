import "server-only";

import { system, withUser, type DbUser } from "../db";
import { lessonMediaUrl } from "../storage/objects";
import {
  isValidErrorRuleAudioPath,
  matchErrorRules,
  normalizeMatchCondition,
  type ErrorRuleDrill,
  type ErrorRuleMinimalPair,
  type MatchedErrorRule,
  type VnErrorRuleRecord,
} from "./error-rules";
import type { LevelThreshold } from "./thresholds";
import type {
  AssessmentResult,
  MatchedDrillView,
  MatchedErrorRuleView,
  MatchedMinimalPairView,
} from "./types";

interface ApprovedRuleRow {
  id: string;
  slug: string;
  status: string;
  priority: number;
  match: unknown;
  title_vi: string;
  explain_vi: string;
  tip_vi: string;
  minimal_pairs: unknown;
  drills: unknown;
  approved_at: string | Date | null;
  updated_at: string | Date;
}

function toIsoString(value: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return value;
}

function parseMinimalPairs(raw: unknown): ErrorRuleMinimalPair[] {
  if (!Array.isArray(raw)) return [];
  const pairs: ErrorRuleMinimalPair[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const wordA = typeof rec.wordA === "string" ? rec.wordA.trim() : "";
    const wordB = typeof rec.wordB === "string" ? rec.wordB.trim() : "";
    if (!wordA || !wordB) continue;
    const ipaA = typeof rec.ipaA === "string" && rec.ipaA.trim() ? rec.ipaA.trim() : undefined;
    const ipaB = typeof rec.ipaB === "string" && rec.ipaB.trim() ? rec.ipaB.trim() : undefined;
    const audioPathA =
      typeof rec.audioPathA === "string" && rec.audioPathA.trim() ? rec.audioPathA.trim() : null;
    const audioPathB =
      typeof rec.audioPathB === "string" && rec.audioPathB.trim() ? rec.audioPathB.trim() : null;
    pairs.push({
      wordA,
      ...(ipaA ? { ipaA } : {}),
      wordB,
      ...(ipaB ? { ipaB } : {}),
      audioPathA,
      audioPathB,
    });
  }
  return pairs;
}

function parseDrills(raw: unknown): ErrorRuleDrill[] {
  if (!Array.isArray(raw)) return [];
  const drills: ErrorRuleDrill[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const text = typeof rec.text === "string" ? rec.text.trim() : "";
    if (!text) continue;
    const id = typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : `d${i + 1}`;
    const targetWord =
      typeof rec.targetWord === "string" && rec.targetWord.trim()
        ? rec.targetWord.trim()
        : undefined;
    const audioPath =
      typeof rec.audioPath === "string" && rec.audioPath.trim() ? rec.audioPath.trim() : null;
    drills.push({
      id,
      text,
      ...(targetWord ? { targetWord } : {}),
      audioPath,
    });
  }
  return drills;
}

function safeAudioUrl(audioPath: string | null | undefined): string | null {
  if (!audioPath) return null;
  const trimmed = audioPath.trim();
  if (!isValidErrorRuleAudioPath(trimmed)) return null;
  try {
    return lessonMediaUrl(trimmed);
  } catch {
    return null;
  }
}

export function toMatchedErrorRuleView(matched: MatchedErrorRule): MatchedErrorRuleView {
  const { rule, evidence, lowestScore } = matched;

  const minimalPairs: MatchedMinimalPairView[] = rule.minimalPairs.map((pair) => ({
    wordA: pair.wordA,
    ...(pair.ipaA ? { ipaA: pair.ipaA } : {}),
    wordB: pair.wordB,
    ...(pair.ipaB ? { ipaB: pair.ipaB } : {}),
    audioUrlA: safeAudioUrl(pair.audioPathA),
    audioUrlB: safeAudioUrl(pair.audioPathB),
  }));

  const drills: MatchedDrillView[] = rule.drills.map((drill) => ({
    id: drill.id,
    text: drill.text,
    ...(drill.targetWord ? { targetWord: drill.targetWord } : {}),
    audioUrl: safeAudioUrl(drill.audioPath),
  }));

  return {
    ruleId: rule.id,
    slug: rule.slug,
    titleVi: rule.titleVi,
    explainVi: rule.explainVi,
    tipVi: rule.tipVi,
    minimalPairs,
    drills,
    evidence: evidence.map((item) => ({
      wordIndex: item.wordIndex,
      word: item.word,
      phoneme: item.phoneme,
      score: item.score,
      position: item.position,
    })),
    lowestScore,
  };
}

export async function loadApprovedErrorRules(user: DbUser): Promise<VnErrorRuleRecord[]> {
  const rows = await withUser(user, (db) =>
    db.query<ApprovedRuleRow>(
      `select id, slug, status, priority, match, title_vi, explain_vi, tip_vi,
              minimal_pairs, drills, approved_at, updated_at
       from public.vn_error_rule
       where status = 'approved'
       order by priority asc, created_at desc`,
    ),
  );

  const records: VnErrorRuleRecord[] = [];
  for (const row of rows) {
    const normalizedMatch = normalizeMatchCondition(row.match);
    if (!normalizedMatch.ok) continue;

    records.push({
      id: row.id,
      slug: row.slug,
      status: "approved",
      priority: Number(row.priority) || 100,
      match: normalizedMatch.value,
      titleVi: row.title_vi,
      explainVi: row.explain_vi,
      tipVi: row.tip_vi,
      minimalPairs: parseMinimalPairs(row.minimal_pairs),
      drills: parseDrills(row.drills),
      matches7d: 0,
      approvedAt: toIsoString(row.approved_at),
      approvedByEmail: null,
      updatedAt: toIsoString(row.updated_at) ?? new Date(0).toISOString(),
    });
  }

  return records;
}

export async function matchApprovedErrorRulesForAssessment(
  user: DbUser,
  assessment: Pick<AssessmentResult, "words">,
  options?: { threshold?: LevelThreshold; limit?: number },
): Promise<MatchedErrorRuleView[]> {
  if (!Array.isArray(assessment.words) || assessment.words.length === 0) {
    return [];
  }

  const rules = await loadApprovedErrorRules(user);
  if (rules.length === 0) return [];

  const matched = matchErrorRules(assessment, rules, {
    threshold: options?.threshold,
    limit: options?.limit ?? 2,
  });

  return matched.map(toMatchedErrorRuleView);
}

export async function recordErrorRuleMatches(ruleIds: readonly string[]): Promise<void> {
  const uniqueIds = Array.from(
    new Set(
      ruleIds
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => id.length > 0),
    ),
  );
  if (uniqueIds.length === 0) return;

  await system((db) =>
    db.query(
      `insert into public.vn_error_rule_match_log (rule_id)
       select unnest($1::uuid[])`,
      [uniqueIds],
    ),
  );
}
