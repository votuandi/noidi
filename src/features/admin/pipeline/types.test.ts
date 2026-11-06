import { expectTypeOf, it } from "vitest";
import type { PipelineResult, RunEntry, RunLock } from "./types";
it("khóa và kết quả dùng hợp đồng chung", () => {
  expectTypeOf<RunEntry["source"]>().toEqualTypeOf<RunLock["source"]>();
  expectTypeOf<Extract<PipelineResult<{ slug: string }>, { ok: true }>["slug"]>().toEqualTypeOf<string>();
});
