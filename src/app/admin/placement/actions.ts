"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "../../../lib/auth/session";
import { withUser } from "../../../lib/db";
import { segmentsFromPayload } from "../../../features/player/controls";
import {
  isValidSegmentId,
  isValidUuid,
  parsePlacementBand,
  type PlacementBand,
} from "../../../features/placement/config";

export type SavePlacementItemInput = {
  band: string;
  lessonId: string;
  segmentId: string;
  question: string;
  options: string[];
  answerIndex: number;
};

export type PlacementActionResult =
  | { ok: true; band: PlacementBand }
  | { ok: false; error: string };

export async function savePlacementItemAction(
  input: SavePlacementItemInput,
): Promise<PlacementActionResult> {
  const admin = await requireAdmin("/admin/placement");

  const band = parsePlacementBand(input.band);
  if (!band) {
    return { ok: false, error: "Mức độ khó không hợp lệ." };
  }
  if (!isValidUuid(input.lessonId)) {
    return { ok: false, error: "Mã bài học không hợp lệ." };
  }
  if (!isValidSegmentId(input.segmentId)) {
    return { ok: false, error: "Mã câu không hợp lệ." };
  }

  const question = typeof input.question === "string" ? input.question.trim() : "";
  if (question.length < 5 || question.length > 300) {
    return { ok: false, error: "Câu hỏi hiểu ý cần dài từ 5 đến 300 ký tự." };
  }

  if (!Array.isArray(input.options)) {
    return { ok: false, error: "Danh sách lựa chọn không hợp lệ." };
  }
  const options = input.options
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim());
  if (options.length < 2 || options.length > 4 || options.some((item) => item.length === 0)) {
    return { ok: false, error: "Cần từ 2 đến 4 lựa chọn không bỏ trống." };
  }

  if (
    typeof input.answerIndex !== "number" ||
    !Number.isInteger(input.answerIndex) ||
    input.answerIndex < 0 ||
    input.answerIndex >= options.length
  ) {
    return { ok: false, error: "Đáp án đúng không hợp lệ." };
  }

  try {
    const outcome = await withUser(admin, async (db) => {
      const lesson = await db.one<{
        id: string;
        slug: string;
        version: number;
        payload: unknown;
      }>(
        `select l.id, l.slug, l.version, lc.payload
         from public.lesson l
         left join public.lesson_content lc
           on lc.lesson_id = l.id and lc.version = l.version
         where l.id = $1`,
        [input.lessonId],
      );

      if (!lesson) {
        return { kind: "error" as const, error: "Không tìm thấy bài học." };
      }

      const parsed = segmentsFromPayload(lesson.payload);
      if (!parsed || !parsed.segments.some((seg) => seg.id === input.segmentId)) {
        return {
          kind: "error" as const,
          error: "Câu đã chọn không tồn tại trong transcript của bài.",
        };
      }

      const prev = await db.one<{ slug: string }>(
        `select l.slug
         from public.placement_item pi
         join public.lesson l on l.id = pi.lesson_id
         where pi.band = $1`,
        [band],
      );

      await db.query(
        `insert into public.placement_item
           (band, lesson_id, segment_id, question, options, answer_index, updated_by)
         values ($1, $2, $3, $4, $5::jsonb, $6, $7)
         on conflict (band) do update set
           lesson_id = excluded.lesson_id,
           segment_id = excluded.segment_id,
           question = excluded.question,
           options = excluded.options,
           answer_index = excluded.answer_index,
           updated_by = excluded.updated_by`,
        [band, lesson.id, input.segmentId, question, JSON.stringify(options), input.answerIndex, admin.id],
      );

      return {
        kind: "ok" as const,
        slug: lesson.slug,
        previousSlug: prev?.slug ?? null,
      };
    });

    if (outcome.kind === "error") {
      return { ok: false, error: outcome.error };
    }

    revalidatePath("/admin/placement");
    revalidatePath(`/admin/lessons/system/${outcome.slug}`);
    if (outcome.previousSlug && outcome.previousSlug !== outcome.slug) {
      revalidatePath(`/admin/lessons/system/${outcome.previousSlug}`);
    }

    return { ok: true, band };
  } catch {
    return { ok: false, error: "Không lưu được đoạn xếp trình độ. Thử lại sau." };
  }
}

export async function deletePlacementItemAction(input: {
  band: string;
}): Promise<PlacementActionResult> {
  const admin = await requireAdmin("/admin/placement");

  const band = parsePlacementBand(input.band);
  if (!band) {
    return { ok: false, error: "Mức độ khó không hợp lệ." };
  }

  try {
    const deletedSlug = await withUser(admin, async (db) => {
      const existing = await db.one<{ slug: string }>(
        `select l.slug
         from public.placement_item pi
         join public.lesson l on l.id = pi.lesson_id
         where pi.band = $1`,
        [band],
      );
      await db.query("delete from public.placement_item where band = $1", [band]);
      return existing?.slug ?? null;
    });

    revalidatePath("/admin/placement");
    if (deletedSlug) {
      revalidatePath(`/admin/lessons/system/${deletedSlug}`);
    }

    return { ok: true, band };
  } catch {
    return { ok: false, error: "Không gỡ được đoạn xếp trình độ. Thử lại sau." };
  }
}
