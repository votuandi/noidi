import { requireAdmin } from "../../lib/auth/session";
import { system, withUser } from "../../lib/db/pool";
import {
  normalizeMatchCondition,
  type ErrorRuleDrill,
  type ErrorRuleMinimalPair,
  type ErrorRuleStatus,
  type ValidatedErrorRuleInput,
  type VnErrorRuleRecord,
} from "../../lib/scoring/error-rules";
import {
  resolveErrorRuleTtsProvider,
  type ErrorRuleTtsProvider,
} from "../../lib/tts/error-rule-tts";

export interface TtsAvailability {
  available: boolean;
  provider: ErrorRuleTtsProvider | null;
}

export function getTtsAvailability(): TtsAvailability {
  const provider = resolveErrorRuleTtsProvider();
  return { available: provider !== null, provider };
}

interface RawErrorRuleRow {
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
  matches_7d: number | string | null;
  approved_at: string | Date | null;
  approved_by: string | null;
  updated_at: string | Date;
}

function normalizeMinimalPairs(raw: unknown): ErrorRuleMinimalPair[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => ({
      wordA: typeof item.wordA === "string" ? item.wordA : "",
      ...(typeof item.ipaA === "string" && item.ipaA ? { ipaA: item.ipaA } : {}),
      wordB: typeof item.wordB === "string" ? item.wordB : "",
      ...(typeof item.ipaB === "string" && item.ipaB ? { ipaB: item.ipaB } : {}),
      audioPathA: typeof item.audioPathA === "string" && item.audioPathA ? item.audioPathA : null,
      audioPathB: typeof item.audioPathB === "string" && item.audioPathB ? item.audioPathB : null,
    }));
}

function normalizeDrills(raw: unknown): ErrorRuleDrill[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item, idx) => ({
      id: typeof item.id === "string" && item.id ? item.id : `d${idx + 1}`,
      text: typeof item.text === "string" ? item.text : "",
      ...(typeof item.targetWord === "string" && item.targetWord
        ? { targetWord: item.targetWord }
        : {}),
      audioPath: typeof item.audioPath === "string" && item.audioPath ? item.audioPath : null,
    }));
}

function toIsoString(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return value;
}

function mapRowToRecord(
  row: RawErrorRuleRow,
  emailById: ReadonlyMap<string, string>,
): VnErrorRuleRecord {
  const matchResult = normalizeMatchCondition(row.match);
  const match = matchResult.ok
    ? matchResult.value
    : {
        phonemes: ["s"],
        position: "final" as const,
        errorType: "missing_sound" as const,
        maxScore: 60,
      };

  const status: ErrorRuleStatus = row.status === "approved" ? "approved" : "draft";
  const matches7d =
    typeof row.matches_7d === "number"
      ? row.matches_7d
      : typeof row.matches_7d === "string"
        ? Number.parseInt(row.matches_7d, 10) || 0
        : 0;

  return {
    id: row.id,
    slug: row.slug,
    status,
    priority: row.priority,
    match,
    titleVi: row.title_vi,
    explainVi: row.explain_vi,
    tipVi: row.tip_vi,
    minimalPairs: normalizeMinimalPairs(row.minimal_pairs),
    drills: normalizeDrills(row.drills),
    matches7d,
    approvedAt: toIsoString(row.approved_at),
    approvedByEmail: row.approved_by ? (emailById.get(row.approved_by) ?? null) : null,
    updatedAt: toIsoString(row.updated_at) ?? new Date().toISOString(),
  };
}

async function resolveApproverEmails(
  rows: readonly RawErrorRuleRow[],
): Promise<Map<string, string>> {
  const uniqueIds = Array.from(
    new Set(rows.map((r) => r.approved_by).filter((id): id is string => Boolean(id))),
  );
  if (uniqueIds.length === 0) return new Map();
  const users = await system((db) =>
    db.query<{ id: string; email: string }>(
      "select id, email from auth.users where id = any($1::uuid[])",
      [uniqueIds],
    ),
  );
  return new Map(users.map((u) => [u.id, u.email]));
}

const SELECT_ERROR_RULE_SQL = `
  select
    r.id,
    r.slug,
    r.status,
    r.priority,
    r.match,
    r.title_vi,
    r.explain_vi,
    r.tip_vi,
    r.minimal_pairs,
    r.drills,
    coalesce(m.matches_7d, 0)::int as matches_7d,
    r.approved_at,
    r.approved_by,
    r.updated_at
  from public.vn_error_rule r
  left join (
    select rule_id, count(*)::int as matches_7d
    from public.vn_error_rule_match_log
    where matched_at >= now() - interval '7 days'
    group by rule_id
  ) m on m.rule_id = r.id
`;

export async function listAdminErrorRules(): Promise<VnErrorRuleRecord[]> {
  const admin = await requireAdmin("/admin/error-rules");
  const rows = await withUser(admin, (db) =>
    db.query<RawErrorRuleRow>(`${SELECT_ERROR_RULE_SQL} order by r.priority asc, r.created_at desc`),
  );
  const emailById = await resolveApproverEmails(rows);
  return rows.map((row) => mapRowToRecord(row, emailById));
}

export async function getAdminErrorRuleById(id: string): Promise<VnErrorRuleRecord | null> {
  const admin = await requireAdmin("/admin/error-rules");
  const row = await withUser(admin, (db) =>
    db.one<RawErrorRuleRow>(`${SELECT_ERROR_RULE_SQL} where r.id = $1`, [id]),
  );
  if (!row) return null;
  const emailById = await resolveApproverEmails([row]);
  return mapRowToRecord(row, emailById);
}

export async function createAdminErrorRule(
  input: ValidatedErrorRuleInput,
): Promise<VnErrorRuleRecord> {
  const admin = await requireAdmin("/admin/error-rules");
  const createdId = await withUser(admin, async (db) => {
    const row = await db.one<{ id: string }>(
      `insert into public.vn_error_rule
         (slug, status, priority, match, title_vi, explain_vi, tip_vi, minimal_pairs, drills, updated_by)
       values
         ($1, 'draft', $2, $3::jsonb, $4, $5, $6, $7::jsonb, $8::jsonb, $9)
       returning id`,
      [
        input.slug,
        input.priority,
        JSON.stringify(input.match),
        input.titleVi,
        input.explainVi,
        input.tipVi,
        JSON.stringify(input.minimalPairs),
        JSON.stringify(input.drills),
        admin.id,
      ],
    );
    if (!row) throw new Error("Không tạo được luật lỗi phát âm.");
    return row.id;
  });

  const record = await getAdminErrorRuleById(createdId);
  if (!record) throw new Error("Không đọc lại được luật vừa tạo.");
  return record;
}

export async function updateAdminErrorRule(
  id: string,
  input: ValidatedErrorRuleInput,
): Promise<VnErrorRuleRecord | null> {
  const admin = await requireAdmin("/admin/error-rules");
  const updatedId = await withUser(admin, async (db) => {
    const row = await db.one<{ id: string }>(
      `update public.vn_error_rule
       set
         slug = $2,
         priority = $3,
         match = $4::jsonb,
         title_vi = $5,
         explain_vi = $6,
         tip_vi = $7,
         minimal_pairs = $8::jsonb,
         drills = $9::jsonb,
         updated_by = $10
       where id = $1
       returning id`,
      [
        id,
        input.slug,
        input.priority,
        JSON.stringify(input.match),
        input.titleVi,
        input.explainVi,
        input.tipVi,
        JSON.stringify(input.minimalPairs),
        JSON.stringify(input.drills),
        admin.id,
      ],
    );
    return row?.id ?? null;
  });

  if (!updatedId) return null;
  return getAdminErrorRuleById(updatedId);
}

export async function setAdminErrorRuleStatus(
  id: string,
  status: ErrorRuleStatus,
): Promise<VnErrorRuleRecord | null> {
  const admin = await requireAdmin("/admin/error-rules");
  const updatedId = await withUser(admin, async (db) => {
    const row = await db.one<{ id: string }>(
      `update public.vn_error_rule
       set
         status = $2,
         approved_by = case when $2 = 'approved' then $3::uuid else approved_by end,
         approved_at = case when $2 = 'approved' then now() else approved_at end,
         updated_by = $3::uuid
       where id = $1
       returning id`,
      [id, status, admin.id],
    );
    return row?.id ?? null;
  });

  if (!updatedId) return null;
  return getAdminErrorRuleById(updatedId);
}

export async function deleteAdminErrorRule(id: string): Promise<boolean> {
  const admin = await requireAdmin("/admin/error-rules");
  return withUser(admin, async (db) => {
    const row = await db.one<{ id: string }>(
      `delete from public.vn_error_rule where id = $1 returning id`,
      [id],
    );
    return Boolean(row);
  });
}
