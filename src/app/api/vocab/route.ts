import { resolveAppOrigin } from "../../../lib/auth/origin";
import { getCurrentUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";
import { readLimited } from "../../../lib/http/read-limited";
import { parseVocabBody } from "../../../features/vocab/save";
import { vocabFromPayload } from "../../../features/vocab/cards";
import { segmentsFromPayload } from "../../../features/player/controls";
import { normalizeTermKey, resolveTranscriptSelection } from "../../../features/vocab/lookup";
import { resolvePinnedLessonPayload } from "../../../features/vocab/lookup-data";

const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

const DEDUP_CASE_SQL =
  "delete from public.vocab_item where user_id = $1 and lesson_id = $2 and lower(term) = lower($3) and term <> $3";

const UPSERT_SQL = `insert into public.vocab_item (
  user_id, term, lesson_id, segment_id, content_version, context_text,
  start_ms, end_ms, ipa, meaning_vi, meaning_source
) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
on conflict (user_id, lesson_id, term) do update set
  segment_id = excluded.segment_id,
  content_version = excluded.content_version,
  context_text = excluded.context_text,
  start_ms = excluded.start_ms,
  end_ms = excluded.end_ms,
  ipa = excluded.ipa,
  meaning_vi = excluded.meaning_vi,
  meaning_source = excluded.meaning_source`;

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) return reply(403);

  const user = await getCurrentUser();
  if (!user) return reply(401);

  const text = await readLimited(request, 1024);
  if (text === null) return reply(413);

  const body = parseVocabBody(text);
  if (!body) {
    try {
      const value = JSON.parse(text);
      if (
        value &&
        typeof value.slug === "string" &&
        (value.slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(value.slug))
      ) {
        return reply(404);
      }
    } catch {
      /* JSON sai → 400. */
    }
    return reply(400);
  }

  try {
    return await withUser(user, async (db) => {
      if (body.kind === "card") {
        const lesson = await db.one<{ id: string; published: number }>(
          "select id, coalesce(published_version, version) as published from public.lesson where slug = $1 and status = 'published'",
          [body.slug],
        );
        if (!lesson || body.version > lesson.published) return reply(404);

        const content = await db.one<{ payload: unknown }>(
          "select payload from public.lesson_content where lesson_id = $1 and version = $2",
          [lesson.id, body.version],
        );
        const card = vocabFromPayload(content?.payload).find((v) => v.term === body.term);
        if (!card) return reply(404);

        if (body.saved) {
          const seg = segmentsFromPayload(content?.payload)?.segments.find((s) => s.id === card.segmentId);
          const contextText = seg ? seg.text.trim().slice(0, 500) : null;
          const startMs = seg ? seg.startMs : card.startMs;
          const endMs = seg ? seg.endMs : card.endMs;
          await db.query(DEDUP_CASE_SQL, [user.id, lesson.id, body.term]);
          await db.query(UPSERT_SQL, [
            user.id,
            body.term,
            lesson.id,
            card.segmentId,
            body.version,
            contextText,
            startMs,
            endMs,
            card.ipa,
            card.vi,
            "approved",
          ]);
        } else {
          await db.query(
            "delete from public.vocab_item where user_id = $1 and lesson_id = $2 and lower(term) = lower($3)",
            [user.id, lesson.id, body.term],
          );
        }
        return reply(204);
      }

      // Biến thể B: chọn từ/cụm trên transcript
      const pinned = await resolvePinnedLessonPayload(db, user.id, body.slug, body.version);
      if (!pinned) return reply(404);

      const selection = resolveTranscriptSelection(
        pinned.payload,
        body.segmentId,
        body.fromWord,
        body.toWord,
      );
      if (!selection) return reply(404);

      if (!body.saved) {
        await db.query(
          "delete from public.vocab_item where user_id = $1 and lesson_id = $2 and lower(term) = $3",
          [user.id, pinned.lessonId, selection.termKey],
        );
        return reply(204);
      }

      let saveTerm = selection.term;
      let ipa: string;
      let meaningVi: string;
      let meaningSource: "approved" | "auto_dict" | "auto_ai";

      if (selection.approved) {
        const candidates = vocabFromPayload(pinned.payload).filter(
          (c) => c.segmentId === selection.segmentId && normalizeTermKey(c.term) === selection.termKey,
        );
        let matched = candidates[0] ?? null;
        for (const c of candidates.slice(1)) {
          const bestDist = Math.abs((matched.startMs ?? selection.wordStartMs) - selection.wordStartMs);
          const curDist = Math.abs((c.startMs ?? selection.wordStartMs) - selection.wordStartMs);
          if (curDist < bestDist) matched = c;
        }
        if (matched) saveTerm = matched.term;
        ipa = selection.approved.ipa;
        meaningVi = selection.approved.meaningVi;
        meaningSource = "approved";
      } else {
        const cached = await db.one<{
          ipa: string;
          meaning_vi: string;
          meaning_source: "auto_dict" | "auto_ai";
        }>(
          "select ipa, meaning_vi, meaning_source from public.vocab_lookup_cache where lesson_id = $1 and content_version = $2 and segment_id = $3 and term_key = $4 and expires_at > now()",
          [pinned.lessonId, pinned.version, selection.segmentId, selection.termKey],
        );
        if (!cached) return reply(404);
        ipa = cached.ipa;
        meaningVi = cached.meaning_vi;
        meaningSource = cached.meaning_source;
      }

      await db.query(DEDUP_CASE_SQL, [user.id, pinned.lessonId, saveTerm]);
      await db.query(UPSERT_SQL, [
        user.id,
        saveTerm,
        pinned.lessonId,
        selection.segmentId,
        pinned.version,
        selection.contextText,
        selection.sentenceStartMs,
        selection.sentenceEndMs,
        ipa,
        meaningVi,
        meaningSource,
      ]);
      return reply(204);
    });
  } catch {
    return reply(500);
  }
}
