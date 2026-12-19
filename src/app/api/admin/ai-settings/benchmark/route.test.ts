import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  after: vi.fn(),
  getCurrentUser: vi.fn(),
  withUser: vi.fn(),
  system: vi.fn(),
  query: vi.fn(),
  one: vi.fn(),
  systemQuery: vi.fn(),
  runSummaryBenchmark: vi.fn(),
}));

vi.mock("next/server", () => ({
  after: mocks.after,
}));

vi.mock("../../../../../lib/auth/session", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));

vi.mock("../../../../../lib/db/pool", async () => {
  const actual = await vi.importActual<typeof import("../../../../../lib/db/pool")>(
    "../../../../../lib/db/pool",
  );
  return {
    pgError: actual.pgError,
    withUser: mocks.withUser,
    system: mocks.system,
  };
});

vi.mock("../../../../../features/tests/summary-benchmark", () => ({
  runSummaryBenchmark: mocks.runSummaryBenchmark,
}));

import { GET, POST } from "./route";

const RUN_ID = "11111111-1111-4111-8111-111111111111";

const SAMPLE_ROW = {
  id: RUN_ID,
  actor_id: "admin-1",
  provider: "openai",
  model: "gpt-4.1-mini",
  status: "running",
  total_cases: 20,
  completed_cases: 0,
  runs_per_case: 3,
  avg_score: null,
  max_diff: null,
  p95_latency_ms: null,
  schema_errors: 0,
  passed: false,
  results: null,
  error_message: null,
  started_at: "2026-12-18T10:00:00.000Z",
  finished_at: null,
};

function makePost(body: unknown, origin: string | null = "http://localhost:8050") {
  return new Request("http://localhost:8050/api/admin/ai-settings/benchmark", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: origin ? { origin } : {},
  });
}

function makeGet(query = "") {
  return new Request(`http://localhost:8050/api/admin/ai-settings/benchmark${query}`, {
    method: "GET",
  });
}

const origOpenAiKey = process.env.OPENAI_API_KEY;
const origFake = process.env.NOIDI_LLM_FAKE;

beforeEach(() => {
  vi.resetAllMocks();
  process.env.OPENAI_API_KEY = "sk-secret-openai-key";
  delete process.env.NOIDI_LLM_FAKE;

  mocks.getCurrentUser.mockResolvedValue({
    id: "admin-1",
    email: "admin@noidi.vn",
    isAdmin: true,
  });
  mocks.withUser.mockImplementation(
    async (_user: unknown, fn: (db: { one: typeof mocks.one; query: typeof mocks.query }) => unknown) =>
      fn({ one: mocks.one, query: mocks.query }),
  );
  mocks.system.mockImplementation(
    async (fn: (db: { query: typeof mocks.systemQuery }) => unknown) =>
      fn({ query: mocks.systemQuery }),
  );
  mocks.query.mockResolvedValue([]);
  mocks.systemQuery.mockResolvedValue([]);
});

afterEach(() => {
  if (origOpenAiKey === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = origOpenAiKey;
  if (origFake === undefined) delete process.env.NOIDI_LLM_FAKE;
  else process.env.NOIDI_LLM_FAKE = origFake;
});

describe("POST /api/admin/ai-settings/benchmark", () => {
  it("blocks bad origin, unauthenticated, and non-admin callers", async () => {
    const badOrigin = await POST(makePost({ provider: "openai", model: "gpt-4.1-mini" }, "https://evil.example"));
    expect(badOrigin.status).toBe(403);

    mocks.getCurrentUser.mockResolvedValueOnce(null);
    const unauth = await POST(makePost({ provider: "openai", model: "gpt-4.1-mini" }));
    expect(unauth.status).toBe(401);

    mocks.getCurrentUser.mockResolvedValueOnce({
      id: "learner-1",
      email: "learner@noidi.vn",
      isAdmin: false,
    });
    const nonAdmin = await POST(makePost({ provider: "openai", model: "gpt-4.1-mini" }));
    expect(nonAdmin.status).toBe(403);
  });

  it("validates payload size, provider key availability, and model regex", async () => {
    const tooBig = await POST(makePost({ provider: "openai", model: "a".repeat(1200) }));
    expect(tooBig.status).toBe(413);

    const noKey = await POST(makePost({ provider: "gemini", model: "gemini-2.5-flash" }));
    expect(noKey.status).toBe(400);

    const badModel = await POST(makePost({ provider: "openai", model: "bad model name!!" }));
    expect(badModel.status).toBe(400);
  });

  it("returns 409 already_running when another non-stale run is active", async () => {
    mocks.one.mockResolvedValueOnce({ id: RUN_ID });
    const res = await POST(makePost({ provider: "openai", model: "gpt-4.1-mini" }));
    expect(res.status).toBe(409);
    const data = await res.json();
    expect(data).toMatchObject({ code: "already_running", runId: RUN_ID });
    expect(mocks.after).not.toHaveBeenCalled();
  });

  it("releases stale runs > 10m, inserts new run, schedules after(), and persists results", async () => {
    // First query: stale update; first one(): no active running; second one(): created row
    mocks.one.mockResolvedValueOnce(null).mockResolvedValueOnce(SAMPLE_ROW);
    mocks.runSummaryBenchmark.mockImplementationOnce(async (opts) => {
      await opts.onCaseDone?.(1, 20);
      await opts.onCaseDone?.(20, 20);
      return {
        totalCases: 20,
        runsPerCase: 3,
        maxDiff: 1.5,
        avgScore: 81.2,
        p95LatencyMs: 910,
        schemaErrors: 0,
        passed: true,
        results: [],
      };
    });

    const res = await POST(makePost({ provider: "openai", model: "gpt-4.1-mini" }));
    expect(res.status).toBe(202);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(body.run.id).toBe(RUN_ID);
    expect(body.run.status).toBe("running");

    // Verify stale cleanup query ran before checking active runs
    expect(mocks.query).toHaveBeenCalledWith(
      expect.stringContaining("status = 'failed'"),
      [10],
    );

    // Execute scheduled after() callback
    expect(mocks.after).toHaveBeenCalledTimes(1);
    const callback = mocks.after.mock.calls[0][0] as () => Promise<void>;
    await callback();

    expect(mocks.runSummaryBenchmark).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "openai",
        model: "gpt-4.1-mini",
        runsPerCase: 3,
        concurrency: 4,
      }),
    );
    // 2 progress updates + 1 final completed update
    expect(mocks.systemQuery).toHaveBeenCalledTimes(3);
    const finalSql = mocks.systemQuery.mock.calls[2][0] as string;
    expect(finalSql).toContain("status = 'completed'");
  });

  it("sanitizes error_message when background benchmark throws (no API key leak)", async () => {
    mocks.one.mockResolvedValueOnce(null).mockResolvedValueOnce(SAMPLE_ROW);
    mocks.runSummaryBenchmark.mockRejectedValueOnce(
      new Error("Upstream 401 with key sk-secret-openai-key"),
    );

    const res = await POST(makePost({ provider: "openai", model: "gpt-4.1-mini" }));
    expect(res.status).toBe(202);

    const callback = mocks.after.mock.calls[0][0] as () => Promise<void>;
    await callback();

    expect(mocks.systemQuery).toHaveBeenCalledTimes(1);
    const [sql, params] = mocks.systemQuery.mock.calls[0];
    expect(sql).toContain("status = 'failed'");
    expect(String(params[0])).not.toContain("sk-secret-openai-key");
    expect(String(params[0])).not.toContain("401");
  });
});

describe("GET /api/admin/ai-settings/benchmark", () => {
  it("blocks non-admin and invalid UUID", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce({
      id: "learner-1",
      email: "learner@noidi.vn",
      isAdmin: false,
    });
    expect((await GET(makeGet())).status).toBe(403);

    const badUuid = await GET(makeGet("?runId=not-a-uuid"));
    expect(badUuid.status).toBe(400);
  });

  it("returns single run by runId or 404 when missing", async () => {
    mocks.one.mockResolvedValueOnce(SAMPLE_ROW);
    const okRes = await GET(makeGet(`?runId=${RUN_ID}`));
    expect(okRes.status).toBe(200);
    const data = await okRes.json();
    expect(data.run.id).toBe(RUN_ID);

    mocks.one.mockResolvedValueOnce(null);
    const notFound = await GET(makeGet(`?runId=${RUN_ID}`));
    expect(notFound.status).toBe(404);
  });

  it("returns recent runs when runId is omitted", async () => {
    mocks.query
      .mockResolvedValueOnce([]) // stale cleanup
      .mockResolvedValueOnce([SAMPLE_ROW]); // select recent
    const res = await GET(makeGet());
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.runs).toHaveLength(1);
    expect(data.runs[0].id).toBe(RUN_ID);
  });
});
