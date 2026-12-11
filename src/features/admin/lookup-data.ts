import "server-only";
import { requireAdmin } from "@/lib/auth/session";
import { withUser } from "@/lib/db";
import { vocabFromPayload } from "@/features/vocab/cards";

export type LessonLookupCount = {
  termKey: string;
  displayTerm: string;
  lookupCount: number;
};

export type LessonLookupVocab = {
  term: string;
  ipa: string;
  vi: string;
  segmentId: string;
};

export type LessonLookupOverview = {
  existsInDb: boolean;
  title: string | null;
  vocabTerms: LessonLookupVocab[];
  lookupCounts: LessonLookupCount[];
};

const EMPTY_OVERVIEW: LessonLookupOverview = {
  existsInDb: false,
  title: null,
  vocabTerms: [],
  lookupCounts: [],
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

export async function getLessonLookupOverview(slug: string): Promise<LessonLookupOverview> {
  if (slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return EMPTY_OVERVIEW;
  const admin = await requireAdmin(`/admin/lessons/${slug}/captions`);
  try {
    return await withUser(admin, async (db) => {
      const lesson = await db.one<{ id: string; title: string; version: number }>(
        "select id, title, coalesce(published_version, version) as version from public.lesson where slug = $1",
        [slug],
      );
      if (!lesson) return EMPTY_OVERVIEW;

      const [content, rows] = await Promise.all([
        db.one<{ payload: unknown }>(
          "select payload from public.lesson_content where lesson_id = $1 and version = $2",
          [lesson.id, lesson.version],
        ),
        db.query<{ term_key: string; display_term: string; lookup_count: number }>(
          "select term_key, display_term, lookup_count from public.admin_vocab_lookup_counts($1)",
          [slug],
        ),
      ]);

      return {
        existsInDb: true,
        title: lesson.title,
        vocabTerms: vocabFromPayload(content?.payload).map((v) => ({
          term: v.term,
          ipa: v.ipa,
          vi: v.vi,
          segmentId: v.segmentId,
        })),
        lookupCounts: rows.map((row) => ({
          termKey: row.term_key,
          displayTerm: row.display_term,
          lookupCount: row.lookup_count,
        })),
      };
    });
  } catch {
    return EMPTY_OVERVIEW;
  }
}
