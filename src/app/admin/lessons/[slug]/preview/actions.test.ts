import { beforeEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
const mock = vi.hoisted(() => ({requireAdmin:vi.fn(),refresh:vi.fn(),withUser:vi.fn(),one:vi.fn(),runPipeline:vi.fn()}));
vi.mock("@/lib/auth/session",()=>({requireAdmin:mock.requireAdmin}));
vi.mock("@/lib/db",()=>({withUser:mock.withUser,pgError:(e:unknown)=>e}));
vi.mock("next/cache",()=>({refresh:mock.refresh}));
vi.mock("../../../../../features/admin/pipeline/run",()=>({runPipeline:mock.runPipeline,contentRoot:()=>"/content"}));
import { saveTranscript } from "./actions";
const payload = JSON.parse(readFileSync("db/seed/lessons/standup-delay-b1/v1/lesson.json","utf8"));
const input = {slug:"standup-delay-b1",source:"db",base:"1",segments:[{id:"s1",text:payload.segments[0].text,words:payload.segments[0].words.map((w:{t:string;s:number;e:number})=>({t:w.t,s:w.s,e:w.e}))}]};
beforeEach(()=>{
 vi.resetAllMocks(); vi.stubEnv("NOIDI_ADMIN_PIPELINE","1");
 mock.requireAdmin.mockResolvedValue({id:"admin"}); mock.runPipeline.mockResolvedValue({ok:true});
 mock.withUser.mockImplementation(async (_u,fn)=>fn({one:mock.one}));
 mock.one.mockResolvedValueOnce({id:"lesson"}).mockResolvedValueOnce({payload}).mockResolvedValueOnce({version:2});
});
it("authenticates before accessing input, pipeline or DB",async()=>{
 mock.requireAdmin.mockRejectedValue(new Error("redirect"));
 await expect(saveTranscript(input)).rejects.toThrow("redirect");
 expect(mock.withUser).not.toHaveBeenCalled(); expect(mock.runPipeline).not.toHaveBeenCalled();
});
it("rejects malformed input and disabled local saves",async()=>{
 expect(await saveTranscript({})).toMatchObject({ok:false,error:"Dữ liệu sửa không hợp lệ."});
 vi.stubEnv("NOIDI_ADMIN_PIPELINE","");
 expect(await saveTranscript({...input,source:"local"})).toMatchObject({ok:false,error:expect.stringContaining("NOIDI_ADMIN_PIPELINE")});
 expect(mock.runPipeline).not.toHaveBeenCalled();
});
it("passes local edits through CLI stdin",async()=>{
 expect(await saveTranscript({...input,source:"local"})).toEqual({ok:true,source:"local"});
 expect(mock.runPipeline).toHaveBeenCalledWith(["transcript-save",input.slug,"--input","-","--root","/content","--json"],{createdAt:"1",segments:input.segments});
 expect(mock.refresh).toHaveBeenCalled();
});
it("creates a DB version and refreshes",async()=>{
 expect(await saveTranscript(input)).toEqual({ok:true,source:"db",version:2});
 expect(mock.one).toHaveBeenLastCalledWith(expect.stringContaining("save_lesson_content"),["lesson",1,expect.any(String)]);
 expect(mock.refresh).toHaveBeenCalled();
});
it("maps stale RPC errors",async()=>{
 mock.withUser.mockRejectedValue({code:"P0001",message:"stale_version"});
 expect(await saveTranscript(input)).toEqual({ok:false,error:"Bài vừa có phiên bản mới. Tải lại trang rồi sửa lại."});
 expect(mock.refresh).not.toHaveBeenCalled();
});
