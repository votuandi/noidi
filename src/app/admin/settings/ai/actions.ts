"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "../../../../lib/auth/session";
import { withUser } from "../../../../lib/db/pool";
import type { Tables } from "../../../../lib/db/types";
import { listAvailableAiProviders } from "../../../../lib/llm/providers";
import {
  defaultAiSettings,
  isContentEffort,
  isLlmProviderName,
} from "../../../../features/admin/ai-settings";
import { MODEL_PATTERN } from "../../../../features/admin/pipeline/run";

export type AiSettingsActionState = {
  status: "idle" | "saved" | "error";
  message?: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readField(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function saveContentAiSettingsAction(
  _prev: AiSettingsActionState,
  formData: FormData,
): Promise<AiSettingsActionState> {
  const user = await requireAdmin("/admin/settings/ai");

  const contentProvider = readField(formData, "contentProvider").toLowerCase();
  const contentModel = readField(formData, "contentModel");
  const contentEffort = readField(formData, "contentEffort").toLowerCase();

  if (!isLlmProviderName(contentProvider)) {
    return { status: "error", message: "Nhà cung cấp sinh nội dung không hợp lệ." };
  }

  const available = listAvailableAiProviders();
  if (!available.some((p) => p.name === contentProvider)) {
    return {
      status: "error",
      message: "Nhà cung cấp này chưa được cấu hình khóa API.",
    };
  }

  if (!MODEL_PATTERN.test(contentModel)) {
    return { status: "error", message: "Tên model sinh nội dung không hợp lệ." };
  }

  if (!isContentEffort(contentEffort)) {
    return { status: "error", message: "Mức effort không hợp lệ." };
  }

  try {
    await withUser(user, async (db) => {
      const existing = await db.one<Tables<"ai_setting">>(
        "select * from public.ai_setting where id = 1",
      );
      const fallback = defaultAiSettings();

      const fromProvider = existing?.content_provider ?? fallback.contentProvider;
      const fromModel = existing?.content_model ?? fallback.contentModel;
      const summaryProvider = existing?.summary_provider ?? fallback.summaryProvider;
      const summaryModel = existing?.summary_model ?? fallback.summaryModel;

      await db.query(
        `insert into public.ai_setting
           (id, content_provider, content_model, content_effort, summary_provider, summary_model, updated_by, updated_at)
         values (1, $1, $2, $3, $4, $5, $6, now())
         on conflict (id) do update set
           content_provider = excluded.content_provider,
           content_model = excluded.content_model,
           content_effort = excluded.content_effort,
           updated_by = excluded.updated_by,
           updated_at = now()`,
        [
          contentProvider,
          contentModel,
          contentEffort,
          summaryProvider,
          summaryModel,
          user.id,
        ],
      );

      await db.query(
        `insert into public.ai_setting_event
           (actor_id, kind, from_provider, from_model, to_provider, to_model)
         values ($1, 'content_default', $2, $3, $4, $5)`,
        [user.id, fromProvider, fromModel, contentProvider, contentModel],
      );
    });

    revalidatePath("/admin", "layout");
    return { status: "saved", message: "Đã lưu cài đặt sinh nội dung." };
  } catch {
    return {
      status: "error",
      message: "Không lưu được cài đặt sinh nội dung. Thử lại sau nhé.",
    };
  }
}

export async function activateSummaryModelAction(
  _prev: AiSettingsActionState,
  formData: FormData,
): Promise<AiSettingsActionState> {
  const user = await requireAdmin("/admin/settings/ai");

  const summaryProvider = readField(formData, "summaryProvider").toLowerCase();
  const summaryModel = readField(formData, "summaryModel");
  const benchmarkRunId = readField(formData, "benchmarkRunId");

  if (!isLlmProviderName(summaryProvider)) {
    return { status: "error", message: "Nhà cung cấp chấm tóm tắt không hợp lệ." };
  }

  const available = listAvailableAiProviders();
  if (!available.some((p) => p.name === summaryProvider)) {
    return {
      status: "error",
      message: "Nhà cung cấp này chưa được cấu hình khóa API.",
    };
  }

  if (!MODEL_PATTERN.test(summaryModel)) {
    return { status: "error", message: "Tên model chấm tóm tắt không hợp lệ." };
  }

  if (!UUID_PATTERN.test(benchmarkRunId)) {
    return {
      status: "error",
      message: "Chạy bộ kiểm thử cho model này trước khi bật.",
    };
  }

  try {
    const result = await withUser(user, async (db) => {
      const run = await db.one<Tables<"summary_benchmark_run">>(
        "select * from public.summary_benchmark_run where id = $1",
        [benchmarkRunId],
      );

      if (
        !run ||
        run.provider !== summaryProvider ||
        run.model !== summaryModel
      ) {
        return {
          ok: false as const,
          message: "Chạy bộ kiểm thử cho model này trước khi bật.",
        };
      }

      if (run.status !== "completed") {
        return {
          ok: false as const,
          message: "Bộ kiểm thử chưa hoàn tất nên chưa thể bật model này.",
        };
      }

      if (run.schema_errors > 0) {
        return {
          ok: false as const,
          message: "Có lỗi schema khi chấm nên không thể bật model này.",
        };
      }

      if (run.max_diff === null || Number(run.max_diff) > 5 || !run.passed) {
        return {
          ok: false as const,
          message: "Chênh lệch lớn nhất vượt 5 điểm nên không thể bật model này.",
        };
      }

      const existing = await db.one<Tables<"ai_setting">>(
        "select * from public.ai_setting where id = 1",
      );
      const fallback = defaultAiSettings();

      const fromProvider = existing?.summary_provider ?? fallback.summaryProvider;
      const fromModel = existing?.summary_model ?? fallback.summaryModel;
      const contentProvider = existing?.content_provider ?? fallback.contentProvider;
      const contentModel = existing?.content_model ?? fallback.contentModel;
      const contentEffort = existing?.content_effort ?? fallback.contentEffort;

      await db.query(
        `insert into public.ai_setting
           (id, content_provider, content_model, content_effort, summary_provider, summary_model, updated_by, updated_at)
         values (1, $1, $2, $3, $4, $5, $6, now())
         on conflict (id) do update set
           summary_provider = excluded.summary_provider,
           summary_model = excluded.summary_model,
           updated_by = excluded.updated_by,
           updated_at = now()`,
        [
          contentProvider,
          contentModel,
          contentEffort,
          summaryProvider,
          summaryModel,
          user.id,
        ],
      );

      await db.query(
        `insert into public.ai_setting_event
           (actor_id, kind, from_provider, from_model, to_provider, to_model, benchmark_run_id)
         values ($1, 'summary_model', $2, $3, $4, $5, $6)`,
        [
          user.id,
          fromProvider,
          fromModel,
          summaryProvider,
          summaryModel,
          benchmarkRunId,
        ],
      );

      return { ok: true as const };
    });

    if (!result.ok) {
      return { status: "error", message: result.message };
    }

    revalidatePath("/admin", "layout");
    return { status: "saved", message: "Đã đổi model chấm tóm tắt." };
  } catch {
    return {
      status: "error",
      message: "Không đổi được model chấm tóm tắt. Thử lại sau nhé.",
    };
  }
}
