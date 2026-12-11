import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { loginWithCode, uniqueEmail } from "./helpers/auth";
import { withDb, userIdByEmail } from "./helpers/db";
import { openStep, setListenPasses } from "./helpers/listening";

test.use({ viewport: { width: 375, height: 800 } });
test.setTimeout(90_000);
let slug: string;
let lessonId: string;
const seed = JSON.parse(readFileSync("db/seed/lessons/standup-delay-b1/v1/lesson.json", "utf8"));
test.beforeAll(async () => {
  slug = `e2e-captions-${Date.now()}`;
  const payload = structuredClone(seed);
  payload.id = slug;
  // Chừa khoảng 20 ms để kiểm tra sửa cuối từ +10 ms, rồi tạo chồng từ riêng.
  payload.segments[0].words[1].s = 740;
  await withDb(async db => {
    lessonId = (await db.query<{id:string}>(`insert into public.lesson
      (slug,title,topic,cefr,accent,duration_ms,wpm,media,source,license,status)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'published') returning id`,
      [slug,seed.title,seed.topic,seed.cefr,seed.accent,seed.durationMs,seed.wpm,
        {audio:"standup-delay-b1/v1/audio.m4a"},seed.source,seed.license])).rows[0].id;
    await db.query("insert into public.lesson_content(lesson_id,version,payload) values ($1,1,$2)",[lessonId,payload]);
  });
});
test.afterAll(async () => {
  if (!lessonId) return;
  await withDb(async db => {
    await db.query("delete from public.lesson_progress where lesson_id=$1",[lessonId]);
    await db.query("delete from public.lesson where id=$1",[lessonId]);
  });
});

test("CC, song ngữ, nhớ chế độ, chú thích và tua câu", async ({page}) => {
  const email=uniqueEmail("captions");
  await loginWithCode(page,email);
  // Phụ đề mặc định Tiếng Anh chỉ ở lượt 2: ghi sẵn "đã xong lượt 1".
  await setListenPasses(email, slug, 1);
  await page.goto(`/lesson/${slug}/learn`);
  const player = page.getByRole("region",{name:"Trình phát bài nghe"});
  await expect(player.getByRole("button",{name:"Phụ đề: Tiếng Anh",exact:true})).toBeVisible();
  await expect(player.getByText("Linh",{exact:true}).first()).toBeVisible();
  await expect(player.getByText("Daniel",{exact:true}).first()).toBeVisible();
  await player.getByRole("button",{name:"Phụ đề: Tiếng Anh",exact:true}).click();
  await expect(player.getByText("Hôm qua tôi đã hoàn thành luồng đăng nhập.",{exact:true})).toBeVisible();
  await page.keyboard.press("c");
  await expect(player.getByText("Phụ đề đang tắt",{exact:false})).toBeVisible();
  await player.getByRole("button",{name:"Phụ đề: Tắt",exact:true}).click();
  await player.getByRole("button",{name:"Phụ đề: Tiếng Anh",exact:true}).click();
  await page.reload();
  await page.getByRole("heading", { name: "Từ vựng trước khi nghe", exact: true }).or(player).waitFor();
  if (await page.getByRole("button", { name: "Bỏ qua", exact: true }).isVisible()) await page.getByRole("button", { name: "Bỏ qua", exact: true }).click();
  await expect(player.getByRole("button",{name:"Phụ đề: Song ngữ",exact:true})).toBeVisible();
  await player.getByRole("button",{name:"Nối âm · trọng âm",exact:true}).click();
  await expect(player.locator("span[aria-hidden]").filter({hasText:"‿"}).first()).toBeVisible();
  await player.locator('[data-caption-row="2"] [lang="vi"]').click();
  await expect(player.getByText(/^Câu 3\/6/)).toBeVisible();
  await expect.poll(()=>player.locator("audio").evaluate((a:HTMLAudioElement)=>a.paused)).toBe(false);
});

test("từ sáng bám audio ở 0.5 và 1.25 lần",async({page})=>{
  page.on("console",m=>{if(m.text().startsWith("BAD"))console.log(m.text());});
  const email=uniqueEmail("captions-sync");
  await loginWithCode(page,email);
  // Phụ đề mặc định Tiếng Anh chỉ ở lượt 2: ghi sẵn "đã xong lượt 1".
  await setListenPasses(email, slug, 1);
  await page.goto(`/lesson/${slug}/learn`);
  const player=page.getByRole("region",{name:"Trình phát bài nghe"});
  for(const speed of [0.5,1.25]) {
    await player.getByRole("button",{name:`${speed}×`,exact:true}).click();
    await player.getByRole("slider",{name:"Vị trí phát"}).fill("0");
    await player.getByRole("button",{name:"Phát",exact:true}).click();
    const samples=await player.evaluate(async node=>new Promise<{lit:number;bad:number}>(resolve=>{
      const audio=node.querySelector("audio")!;
      // Chrome headless đôi khi nhảy currentTime ~300 ms trong một khung hình (đồng hồ audio, không phải UI trễ):
      // từ sáng được render từ currentTime của khung trước, nên chỉ tính lệch khi sai so với cả hai mốc.
      const started=performance.now();let lit=0,bad=0,prevMs=-1;
      const off=(ms:number,word:HTMLElement)=>ms<Number(word.dataset.s)-100 || ms>Number(word.dataset.e)+100;
      const sample=()=>{
        const word=node.querySelector<HTMLElement>('[data-active="true"]');
        const ms=audio.currentTime*1000;
        if(word){lit++;if(off(ms,word) && (prevMs < 0 || off(prevMs,word))){bad++;console.log(`BAD ${ms} prev=${prevMs} ${word.dataset.s}-${word.dataset.e} rate=${audio.playbackRate}`);}}
        prevMs=ms;
        if(performance.now()-started>=3000)resolve({lit,bad});else requestAnimationFrame(sample);
      };requestAnimationFrame(sample);
    }));
    expect(samples.lit).toBeGreaterThanOrEqual(20);expect(samples.bad).toBe(0);
    await player.getByRole("button",{name:"Dừng",exact:true}).click();
  }
});

test("đổi tới câu cuối chỉ cuộn khung phụ đề",async({page})=>{
  const email=uniqueEmail("captions-scroll");
  await loginWithCode(page,email);
  // Phụ đề mặc định Tiếng Anh chỉ ở lượt 2: ghi sẵn "đã xong lượt 1".
  await setListenPasses(email, slug, 1);
  await page.goto(`/lesson/${slug}/learn`);
  const player=page.getByRole("region",{name:"Trình phát bài nghe"});
  await player.getByRole("button",{name:"Phụ đề: Tiếng Anh",exact:true}).focus();
  for(let i=1;i<seed.segments.length;i++)await page.keyboard.press("ArrowRight");
  await expect(player.getByText(/^Câu 6\/6/)).toBeVisible();
  await expect.poll(()=>player.locator('[aria-current="true"]').evaluate(row=>{
    const r=row.getBoundingClientRect(),b=row.closest(".overflow-y-auto")!.getBoundingClientRect();
    return r.top>=b.top-1 && r.bottom<=b.bottom+1;
  })).toBe(true);
});

test("admin tạo phiên bản, chặn chồng từ và giữ bản người học đang học dở",async({page,browser})=>{
  const learnerContext=await browser.newContext();
  const learner=await learnerContext.newPage();
  const learnerEmail=uniqueEmail("captions-pinned");
  const adminEmail=uniqueEmail("captions-admin");
  try {
    await loginWithCode(learner,learnerEmail);
    const learnerId=await userIdByEmail(learnerEmail);
    await withDb(db=>db.query("insert into public.lesson_progress(user_id,lesson_id,step,position_ms,listen_passes,content_version) values($1,$2,'listen',0,1,1)",[learnerId,lessonId]));
    await loginWithCode(page,adminEmail);
    await withDb(db=>db.query("insert into public.admin_user(user_id) select id from auth.users where email=$1",[adminEmail]));
    await page.goto(`/admin/lessons/${slug}/preview`);
    await page.getByRole("button", { name: "Bỏ qua", exact: true }).click();
    await expect(page.getByText(/Bản trong DB.*phiên\sbản\s1/)).toBeVisible();
    await openStep(page,"Nghe 2");
    await page.getByRole("button",{name:"Sửa timestamp",exact:true}).click();
    await page.getByRole("button",{name:"Yesterday",exact:true}).click();
    await page.getByRole("button",{name:"Cuối từ tiến 10 ms",exact:true}).click();
    await expect(page.getByText("Cuối 730 ms",{exact:true})).toBeVisible();
    const text=page.getByLabel("Chữ của câu",{exact:true});
    await text.focus();await text.press("End");await page.keyboard.type("c");
    await expect(page.getByRole("button",{name:"Phụ đề: Tiếng Anh",exact:true})).toBeVisible();
    await text.fill(seed.segments[0].text);
    await page.getByRole("button",{name:"Lưu",exact:true}).click();
    await expect(page.getByRole("status").filter({hasText:"Đã lưu phiên bản 2."})).toBeVisible();
    await expect(page.getByText(/Bản trong DB.*phiên\sbản\s2/)).toBeVisible();
    const versions=await withDb(async db=>(await db.query<{version:number; e:number}>("select version,(payload #>> '{segments,0,words,0,e}')::int as e from public.lesson_content where lesson_id=$1 order by version",[lessonId])).rows);
    expect(versions).toEqual([{version:1,e:720},{version:2,e:730}]);
    await page.locator('[data-caption-row="0"]').getByRole("button",{name:"I",exact:true}).click();
    await page.getByRole("button",{name:"Đầu từ lùi 10 ms",exact:true}).click();
    await page.getByRole("button",{name:"Đầu từ lùi 10 ms",exact:true}).click();
    await expect(page.getByText(/chồng lên từ trước/)).toBeVisible();
    await expect(page.getByRole("button",{name:"Lưu",exact:true})).toBeDisabled();
    await learner.goto(`/lesson/${slug}/learn`);
    await expect(learner.locator('[data-caption-row="0"] span[data-s]').first()).toHaveAttribute("data-e","720");
    const freshContext=await browser.newContext();
    try {
      const fresh=await freshContext.newPage();await loginWithCode(fresh,uniqueEmail("captions-fresh"));
      await fresh.goto(`/lesson/${slug}/learn`);
      await fresh.getByRole("button", { name: "Bỏ qua", exact: true }).click();
      await fresh.getByRole("button",{name:"Phụ đề: Tắt",exact:true}).click();
      await expect(fresh.locator('[data-caption-row="0"] span[data-s]').first()).toHaveAttribute("data-e","730");
    } finally {await freshContext.close();}
  } finally {
    await withDb(db=>db.query("delete from public.admin_user where user_id=(select id from auth.users where email=$1)",[adminEmail]));
    await learnerContext.close();
  }
});
