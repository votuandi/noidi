// Nạp bộ luật lỗi phát âm tiếng Việt khởi đầu (db/seed/vn-error-rules.json) vào public.vn_error_rule.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { connect, main, ROOT } from "./lib.mjs";

const SEED_FILE = path.join(ROOT, "db/seed/vn-error-rules.json");

export function loadSeedErrorRules() {
  const raw = fs.readFileSync(SEED_FILE, "utf8");
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("db/seed/vn-error-rules.json phải là mảng không rỗng");
  }
  return parsed;
}

export async function seedErrorRules({ status = "approved", force = false } = {}) {
  const rules = loadSeedErrorRules();
  const client = await connect();
  let inserted = 0;
  let updated = 0;

  try {
    await client.query("begin");
    for (const rule of rules) {
      const sql = force
        ? `insert into public.vn_error_rule
             (slug, status, priority, match, title_vi, explain_vi, tip_vi, minimal_pairs, drills, approved_at)
           values
             ($1, $2, $3, $4::jsonb, $5, $6, $7, $8::jsonb, $9::jsonb, case when $2 = 'approved' then now() else null end)
           on conflict (slug) do update set
             status = excluded.status,
             priority = excluded.priority,
             match = excluded.match,
             title_vi = excluded.title_vi,
             explain_vi = excluded.explain_vi,
             tip_vi = excluded.tip_vi,
             minimal_pairs = excluded.minimal_pairs,
             drills = excluded.drills,
             approved_at = coalesce(public.vn_error_rule.approved_at, excluded.approved_at)
           returning (xmax = 0) as inserted`
        : `insert into public.vn_error_rule
             (slug, status, priority, match, title_vi, explain_vi, tip_vi, minimal_pairs, drills, approved_at)
           values
             ($1, $2, $3, $4::jsonb, $5, $6, $7, $8::jsonb, $9::jsonb, case when $2 = 'approved' then now() else null end)
           on conflict (slug) do nothing
           returning true as inserted`;

      const { rows } = await client.query(sql, [
        rule.slug,
        status,
        rule.priority ?? 100,
        JSON.stringify(rule.match),
        rule.titleVi,
        rule.explainVi,
        rule.tipVi,
        JSON.stringify(rule.minimalPairs ?? []),
        JSON.stringify(rule.drills ?? []),
      ]);

      if (rows[0]?.inserted) inserted += 1;
      else if (rows[0]) updated += 1;
    }
    await client.query("commit");
    if (inserted || updated) {
      console.log(
        `ĐẠT  nạp luật lỗi phát âm: thêm ${inserted}, cập nhật ${updated} (tổng file ${rules.length})`,
      );
    } else {
      console.log(`ĐẠT  ${rules.length} luật lỗi phát âm đã có sẵn trong DB`);
    }
    return { inserted, updated, total: rules.length };
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const force = process.argv.includes("--force");
  const status = process.argv.includes("--draft") ? "draft" : "approved";
  await main(() => seedErrorRules({ status, force }));
}
