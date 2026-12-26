import { expect, it } from "vitest";
import { alignWords, applyTranscriptEdits, editIssues, parseSaveTranscriptInput, redistributeWords, type TranscriptEdit, type EditIssue } from "./transcript-edit";
const words = ["Yesterday", "I", "finished."].map((t, i) => ({ t, s: i * 100, e: i * 100 + 90 }));
const edit = { id: "s1", text: "Yesterday I finished.", words };
it("aligns local and DB punctuation and apostrophes, rejects missing or added words", () => {
  expect(alignWords(edit.text, words)).toEqual([{start:0,end:9},{start:10,end:11},{start:12,end:20}]);
  expect(alignWords("login flow.", [{t:"login"},{t:"flow."}])).toHaveLength(2);
  expect(alignWords("don’t", [{t:"don't"}])).toEqual([{start:0,end:5}]);
  expect(alignWords("Yesterday I really finished.", words)).toBeNull();
  expect(alignWords("Yesterday finished.", words)).toBeNull();
});
it("reports every validation code", () => {
  const bounds = {startMs:0,endMs:300};
  for (const [value, code] of [
    [{...edit,text:""},"text"], [{...edit,text:"really " + edit.text},"align"],
    [{...edit,words:[{t:"Yesterday",s:100,e:100},...words.slice(1)]},"order"],
    [{...edit,words:[{...words[0],e:110},...words.slice(1)]},"overlap"],
    [{...edit,words:[...words.slice(0,2),{...words[2],e:301}]},"bounds"],
  ] as [TranscriptEdit, EditIssue["code"]][]) expect(editIssues(value,bounds).map(i=>i.code)).toContain(code);
});
it("copies payload and preserves annotations while rejecting unknown ids and word counts", () => {
  const payload = {segments:[{...edit,startMs:0,endMs:400,words:words.map(w=>({...w,ipa:"ˈx",weak:true,linkNext:true}))}]};
  const result = applyTranscriptEdits(payload,[{...edit,words:words.map(w=>({...w,e:w.e+1}))}]);
  expect(result.ok).toBe(true);
  if(result.ok) expect(result.payload).toMatchObject({segments:[{words:expect.arrayContaining([expect.objectContaining({ipa:"ˈx",weak:true,linkNext:true,e:91})])}]});
  expect(payload.segments[0].words[0].e).toBe(90);
  expect(applyTranscriptEdits(payload,[{...edit,id:"s2"}]).ok).toBe(false);
  expect(applyTranscriptEdits(payload,[{...edit,words:words.slice(1)}]).ok).toBe(false);
});
it("validates save shape and duplicate segment ids",()=>{
 const input={slug:"lesson-a",source:"db",base:"1",segments:[edit]};
 expect(parseSaveTranscriptInput(input)).toEqual(input);
 expect(parseSaveTranscriptInput({slug:"lesson-a",source:"local",base:"2026-01-01T00:00:00Z",segments:[{...edit,speaker:"B"}]})).not.toBeNull();
 expect(parseSaveTranscriptInput({slug:"lesson-a",source:"local",base:"2026-01-01T00:00:00Z",segments:[{...edit,speaker:"bad"}]})).toBeNull();
 expect(parseSaveTranscriptInput({...input,segments:[edit,edit]})).toBeNull();
 expect(parseSaveTranscriptInput({...input,segments:[{...edit,words:[{t:"x",s:1.5,e:2}]}]})).toBeNull();
});

it("redistributes word timestamps monotonically within segment bounds when adding or removing words", () => {
  const next = redistributeWords("Yesterday I really finished early.", words, 0, 500);
  expect(next.map((w) => w.t)).toEqual(["Yesterday", "I", "really", "finished", "early"]);
  expect(editIssues({ id: "s1", text: "Yesterday I really finished early.", words: next }, { startMs: 0, endMs: 500 })).toEqual([]);
  const shorter = redistributeWords("Finished!", words, 100, 400);
  expect(shorter).toEqual([{ t: "Finished", s: 100, e: 400 }]);
});
