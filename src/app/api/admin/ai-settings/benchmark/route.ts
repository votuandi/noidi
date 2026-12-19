import { after } from "next/server";
import { getCurrentUser } from "../../../../../lib/auth/session";
import { resolveAppOrigin } from "../../../../../lib/auth/origin";
import { pgError, system, withUser } from "../../../../../lib/db/pool";
import type { Tables } from "../../../../../lib/db/types";
import { readLimited } from "../../../../../lib/http/read-limited";
import {
  listAvailableAiProviders,
  type LlmProviderName,
} from "../../../../../lib/llm/providers";
import {
  isLlmProviderName,
  mapBenchmarkRunRow,
  STALE_BENCHMARK_MINUTES,
} from "../../../../../features/admin/ai-settings";
import { MODEL_PATTERN } from "../../../../../features/admin/pipeline/run";
import { runSummaryBenchmark } from "../../../../../features/tests/summary-benchmark";

const HEADERS = { "Cache-Control": "no-store" };
const MAX_BODY_BYTES = 1024;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonReply(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: HEADERS });
}

function emptyReply(status: number): Response {
  return new Response(null, { status, headers: HEADERS });
}

export async function executeBenchmarkRun(
  runId: string,
  provider: LlmProviderName,
  model: string,
): Promise<void> {
  try {
    const report = await runSummaryBenchmark({
      provider,
      model,
      runsPerCase: 3,
      concurrency: 4,
      onCaseDone: async (done) => {
        try {
          await system((db) =>
            db.query(
              `update public.summary_benchmark_run
               set completed_cases = greatest(completed_cases, $1)
               where id = $2 and status = 'running'`,
              [done, runId],
            ),
          );
        } catch {
          // Bỏ qua lỗi cập nhật tiến độ tạm thời; kết quả cuối sẽ được ghi ở bước hoàn tất.
        }
      },
    });

    await system((db) =>
      db.query(
        `update public.summary_benchmark_run
         set status = 'completed',
             completed_cases = $1,
             avg_score = $2,
             max_diff = $3,
             p95_latency_ms = $4,
             schema_errors = $5,
             passed = $6,
             results = $7::jsonb,
             finished_at = now()
         where id = $8`,
        [
          report.totalCases,
          report.avgScore,
          report.maxDiff,
          report.p95LatencyMs,
          report.schemaErrors,
          report.passed,
          JSON.stringify(report.results),
          runId,
        ],
      ),
    );
  } catch {
    try {
      await system((db) =>
        db.query(
          `update public.summary_benchmark_run
           set status = 'failed',
               error_message = $1,
               finished_at = now()
           where id = $2`,
          [
            "Không hoàn tất được bộ kiểm thử. Kiểm tra lại tên model hoặc kết nối nhà cung cấp rồi thử lại.",
            runId,
          ],
        ),
      );
    } catch {
      // Không để ngoại lệ chưa bắt làm lỗi worker nền.
    }
  }
}

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) {
    return emptyReply(403);
  }

  const user = await getCurrentUser();
  if (!user) return emptyReply(401);
  if (!user.isAdmin) return emptyReply(403);

  const rawBody = await readLimited(request, MAX_BODY_BYTES);
  if (rawBody === null) return emptyReply(413);

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return jsonReply({ code: "invalid", message: "Dữ liệu gửi lên không hợp lệ." }, 400);
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return jsonReply({ code: "invalid", message: "Dữ liệu gửi lên không hợp lệ." }, 400);
  }

  const rawProvider =
    typeof (parsed as Record<string, unknown>).provider === "string"
      ? ((parsed as Record<string, unknown>).provider as string).trim().toLowerCase()
      : "";
  const model =
    typeof (parsed as Record<string, unknown>).model === "string"
      ? ((parsed as Record<string, unknown>).model as string).trim()
      : "";

  if (!isLlmProviderName(rawProvider)) {
    return jsonReply({ code: "invalid", message: "Nhà cung cấp AI không hợp lệ." }, 400);
  }

  const available = listAvailableAiProviders();
  if (!available.some((p) => p.name === rawProvider)) {
    return jsonReply(
      { code: "unavailable", message: "Nhà cung cấp này chưa được cấu hình khóa API." },
      400,
    );
  }

  if (!MODEL_PATTERN.test(model)) {
    return jsonReply({ code: "invalid", message: "Tên model không hợp lệ." }, 400);
  }

  try {
    const outcome = await withUser(user, async (db) => {
      await db.query(
        `update public.summary_benchmark_run
         set status = 'failed',
             error_message = 'Lượt kiểm thử quá thời gian chờ và đã tự dừng.',
             finished_at = now()
         where status = 'running'
           and started_at < now() - ($1::int * interval '1 minute')`,
        [STALE_BENCHMARK_MINUTES],
      );

      const running = await db.one<{ id: string }>(
        "select id from public.summary_benchmark_run where status = 'running' order by started_at desc limit 1",
      );
      if (running) {
        return { kind: "conflict" as const, runId: running.id };
      }

      const created = await db.one<Tables<"summary_benchmark_run">>(
        `insert into public.summary_benchmark_run
           (actor_id, provider, model, status, total_cases, completed_cases, runs_per_case)
         values ($1, $2, $3, 'running', 20, 0, 3)
         returning *`,
        [user.id, rawProvider, model],
      );
      if (!created) {
        return { kind: "error" as const };
      }
      return { kind: "created" as const, row: created };
    });

    if (outcome.kind === "conflict") {
      return jsonReply(
        {
          code: "already_running",
          runId: outcome.runId,
          message: "Đang có một lượt kiểm thử chạy nền. Chờ hoàn tất rồi thử lại nhé.",
        },
        409,
      );
    }
    if (outcome.kind === "error") {
      return emptyReply(500);
    }

    const run = mapBenchmarkRunRow(outcome.row, user.email);
    after(() => executeBenchmarkRun(run.id, rawProvider, model));

    return jsonReply({ run }, 202);
  } catch (error) {
    if (pgError(error).code === "23505") {
      let runId: string | undefined;
      try {
        const running = await withUser(user, (db) =>
          db.one<{ id: string }>(
            "select id from public.summary_benchmark_run where status = 'running' order by started_at desc limit 1",
          ),
        );
        runId = running?.id;
      } catch {
        // Không chặn phản hồi 409 nếu không đọc được runId.
      }
      return jsonReply(
        {
          code: "already_running",
          ...(runId ? { runId } : {}),
          message: "Đang có một lượt kiểm thử chạy nền. Chờ hoàn tất rồi thử lại nhé.",
        },
        409,
      );
    }
    return emptyReply(500);
  }
}

export async function GET(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return emptyReply(401);
  if (!user.isAdmin) return emptyReply(403);

  const runId = new URL(request.url).searchParams.get("runId");
  if (runId !== null && !UUID_PATTERN.test(runId)) {
    return jsonReply({ code: "invalid", message: "Mã lượt kiểm thử không hợp lệ." }, 400);
  }

  try {
    const data = await withUser(user, async (db) => {
      await db.query(
        `update public.summary_benchmark_run
         set status = 'failed',
             error_message = 'Lượt kiểm thử quá thời gian chờ và đã tự dừng.',
             finished_at = now()
         where status = 'running'
           and started_at < now() - ($1::int * interval '1 minute')`,
        [STALE_BENCHMARK_MINUTES],
      );

      if (runId !== null) {
        const row = await db.one<Tables<"summary_benchmark_run">>(
          "select * from public.summary_benchmark_run where id = $1",
          [runId],
        );
        return { mode: "single" as const, row };
      }

      const rows = await db.query<Tables<"summary_benchmark_run">>(
        "select * from public.summary_benchmark_run order by started_at desc limit 10",
      );
      return { mode: "list" as const, rows };
    });

    if (data.mode === "single") {
      if (!data.row) return emptyReply(404);
      return jsonReply({ run: mapBenchmarkRunRow(data.row) }, 200);
    }

    return jsonReply({ runs: data.rows.map((r) => mapBenchmarkRunRow(r)) }, 200);
  } catch {
    return emptyReply(500);
  }
}
