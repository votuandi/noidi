import "server-only";
import { requireAdmin } from "@/lib/auth/session";
import { withUser } from "@/lib/db";

export type LessonLookupCount = {
  termKey: string;
  displayTerm: string;
  lookupCount: number;
};

export async function getLessonLookupCounts(slug: string): Promise<LessonLookupCount[]> {
  if (slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return [];
  const admin = await requireAdmin(`/admin/lessons/${slug}/captions`);
  try {
    return await withUser(admin, async (db) => {
      const rows = await db.query<{ term_key: string; display_term: string; lookup_count: number }>(
        "select term_key, display_term, lookup_count from public.admin_vocab_lookup_counts($1)",
        [slug],
      );
      return rows.map((row) => ({
        termKey: row.term_key,
        displayTerm: row.display_term,
        lookupCount: row.lookup_count,
      }));
    });
  } catch {
    return [];
  }
}
