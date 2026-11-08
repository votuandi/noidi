import { expect, it } from "vitest";
import { parseProgressBody } from "./progress";
it("accepts exactly a slug and a safe nonnegative integer", () => {
  expect(parseProgressBody('{"slug":"hello-b1","positionMs":0,"version":1}')).toEqual({ slug: "hello-b1", positionMs: 0, version: 1 });
  for (const value of [null, [], {}, { slug: "../bad", positionMs: 0 }, { slug: "a", positionMs: -1 }, { slug: "a", positionMs: 1.5 }, { slug: "a", positionMs: "10" }, { slug: "a", positionMs: 1, extra: true }, { slug: "a", positionMs: Number.MAX_SAFE_INTEGER + 1 }]) expect(parseProgressBody(JSON.stringify(value))).toBeNull();
  expect(parseProgressBody("{" )).toBeNull();
});

it("requires a positive safe version and exactly three keys", () => {
 for (const version of [undefined,0,"1",1.5,Number.MAX_SAFE_INTEGER+1]) expect(parseProgressBody(JSON.stringify({slug:"a",positionMs:0,version}))).toBeNull();
 expect(parseProgressBody(JSON.stringify({slug:"a",positionMs:0,version:1,extra:true}))).toBeNull();
});
