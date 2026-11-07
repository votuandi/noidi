import { expectTypeOf, it } from "vitest";
import type { AudioRunEntry, AudioLock, PipelineResult, RunEntry, RunLock, ScriptLock } from "./types";
it("khóa và kết quả dùng hợp đồng chung", () => {
  expectTypeOf<RunEntry["source"]>().toEqualTypeOf<RunLock["source"]>();
  expectTypeOf<Extract<PipelineResult<{ slug: string }>, { ok: true }>["slug"]>().toEqualTypeOf<string>();
  expectTypeOf<Extract<RunLock, { kind: "audio" }>>().toEqualTypeOf<AudioLock>();
  expectTypeOf<Extract<RunLock, { kind: "script" }>>().toEqualTypeOf<ScriptLock>();
  expectTypeOf<Extract<RunEntry, { kind: "audio" }>>().toEqualTypeOf<AudioRunEntry>();
});
