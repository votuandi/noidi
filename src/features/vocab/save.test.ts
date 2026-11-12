import { expect, it } from "vitest";
import { parseVocabBody } from "./save";
const body = { slug: "standup-delay-b1", version: 1, term: " finished ", saved: true };
it("accepts exactly four keys and trims term", () => { expect(parseVocabBody(JSON.stringify(body))).toEqual({ ...body, term: "finished" }); });
it("rejects invalid shapes and values", () => {
  for (const v of [null, [], {}, { ...body, extra: 1 }, { slug: body.slug, version: 1, term: "a" }, ...["", " ", "a".repeat(61), "a\nb", "a\u007fb"].map(term => ({ ...body, term })), ...[0, 1.5, "1"].map(version => ({ ...body, version })), { ...body, saved: "true" }, { ...body, slug: "../bad" }]) expect(parseVocabBody(JSON.stringify(v))).toBeNull();
  expect(parseVocabBody("{")).toBeNull();
});
