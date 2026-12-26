import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { loginWithCode, uniqueEmail } from "./helpers/auth";
import { withDb } from "./helpers/db";

const SCREENS_DIR = path.join(process.cwd(), "docs/work/E02-US01/screens");
const VIEWPORTS = [
  { name: "375", width: 375, height: 812 },
  { name: "768", width: 768, height: 1024 },
  { name: "1280", width: 1280, height: 800 },
] as const;

async function setAdmin(email: string, grant: boolean) {
  await withDb((db) =>
    db.query(
      grant
        ? "insert into public.admin_user (user_id) select id from auth.users where email = $1 on conflict do nothing"
        : "delete from public.admin_user where user_id = (select id from auth.users where email = $1)",
      [email],
    ),
  );
}

async function captureViewports(page: Page, prefix: string, errors: string[]) {
  fs.mkdirSync(SCREENS_DIR, { recursive: true });
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow, `${prefix} overflow at ${vp.name}px`).toBe(false);
    await page.screenshot({
      path: path.join(SCREENS_DIR, `${prefix}-${vp.name}.png`),
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(errors, `console/page errors on ${prefix}`).toEqual([]);
}

test.describe("E02-US01 · Onboarding và bài xếp trình độ", () => {
  test.setTimeout(120_000);

  test("Admin đánh dấu đủ 6 đoạn, người học làm onboarding (dừng sớm) và sửa trình độ trong Cài đặt", async ({
    browser,
  }) => {
    const adminEmail = uniqueEmail("e02us01-admin");
    const learnerEmail = uniqueEmail("e02us01-learner");

    // 1. Admin flow: đánh dấu đủ 6 mức A2 → B2+ trên bài repeat-on-call-b1
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    const adminErrors: string[] = [];
    adminPage.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("DeprecationWarning")) {
        adminErrors.push(msg.text());
      }
    });
    adminPage.on("pageerror", (err) => adminErrors.push(String(err)));

    try {
      await withDb((db) => db.query("delete from public.placement_item"));
      await loginWithCode(adminPage, adminEmail);
      await setAdmin(adminEmail, true);

      await adminPage.goto("/admin/placement");
      await expect(adminPage.getByRole("heading", { name: "Xếp trình độ" })).toBeVisible();
      await expect(adminPage.getByText("0/6", { exact: false })).toBeVisible();

      await adminPage.goto("/admin/lessons/system/repeat-on-call-b1");
      await expect(adminPage.getByRole("heading", { name: "Đoạn xếp trình độ" })).toBeVisible();

      const bands = ["A2", "A2+", "B1", "B1+", "B2", "B2+"] as const;
      const segments = ["s1", "s2", "s3", "s4", "s5", "s6"] as const;

      for (let i = 0; i < bands.length; i += 1) {
        await adminPage.getByLabel("Chọn câu trong transcript").selectOption(segments[i]);
        await adminPage.getByLabel("Mức độ khó").selectOption(bands[i]);
        await adminPage.getByLabel("Câu hỏi hiểu ý (tiếng Việt)").fill(`Câu hỏi kiểm tra mức ${bands[i]}?`);
        await adminPage.getByPlaceholder("Lựa chọn 1").fill("Đáp án đúng");
        await adminPage.getByPlaceholder("Lựa chọn 2").fill("Đáp án nhiễu 1");
        await adminPage.getByPlaceholder("Lựa chọn 3").fill("Đáp án nhiễu 2");
        await adminPage.getByRole("button", { name: "Lưu đoạn xếp trình độ" }).click();
        await expect(adminPage.getByText("Đã lưu đoạn xếp trình độ.", { exact: false })).toBeVisible();
      }

      await adminPage.goto("/admin/placement");
      await expect(adminPage.getByText("6/6", { exact: false })).toBeVisible();
      await captureViewports(adminPage, "admin-placement", adminErrors);
    } finally {
      await setAdmin(adminEmail, false);
      await adminCtx.close();
    }

    // 2. Learner flow: thấy thẻ mời trên /library -> đi hết /onboarding -> kiểm tra & sửa ở /settings
    const learnerCtx = await browser.newContext();
    const page = await learnerCtx.newPage();
    const learnerErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("DeprecationWarning")) {
        learnerErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => learnerErrors.push(String(err)));

    try {
      await loginWithCode(page, learnerEmail);
      await page.goto("/library");
      await expect(page.getByText("Chưa biết bắt đầu từ bài nào?")).toBeVisible();
      await captureViewports(page, "library-cta", learnerErrors);

      await page.getByRole("link", { name: "Làm bài xếp trình độ" }).click();
      await expect(page).toHaveURL(/\/onboarding/);

      // Bước 1: Mục tiêu
      await captureViewports(page, "onboarding-step1", learnerErrors);
      await page.getByRole("button", { name: /Họp và công việc/ }).click();
      await page.getByRole("button", { name: "Tiếp tục" }).click();

      // Bước 2: Thời gian & nhắc học
      await page.getByRole("button", { name: "15 phút" }).click();
      await page.getByRole("button", { name: "Bắt đầu kiểm tra nghe" }).click();

      // Bước 3: Nghe thích ứng (đúng đoạn A2, sai đoạn A2+, sai đoạn B1 -> dừng sớm)
      await expect(page.getByText("Kiểm tra nghe thích ứng · Mức A2")).toBeVisible();
      await captureViewports(page, "onboarding-step3", learnerErrors);

      // Đoạn 1 (A2): đúng câu s1 ("Sorry, could you say that again?") + đáp án 1
      await page.getByLabel("Chép lại câu bạn nghe:").fill("Sorry, could you say that again?");
      await page.getByRole("radio", { name: "Đáp án đúng" }).check();
      await page.getByRole("button", { name: "Kiểm tra đoạn này" }).click();
      await expect(page.getByRole("button", { name: "Đoạn tiếp theo" })).toBeVisible();
      await page.getByRole("button", { name: "Đoạn tiếp theo" }).click();

      // Đoạn 2 (A2+): sai
      await page.getByLabel("Chép lại câu bạn nghe:").fill("wrong words");
      await page.getByRole("radio", { name: "Đáp án nhiễu 1" }).check();
      await page.getByRole("button", { name: "Kiểm tra đoạn này" }).click();
      await page.getByRole("button", { name: "Đoạn tiếp theo" }).click();

      // Đoạn 3 (B1): sai lần 2 liên tiếp -> dừng sớm
      await page.getByLabel("Chép lại câu bạn nghe:").fill("completely wrong");
      await page.getByRole("radio", { name: "Đáp án nhiễu 2" }).check();
      await page.getByRole("button", { name: "Kiểm tra đoạn này" }).click();
      await expect(
        page.getByText("Đã đủ dữ liệu để ước lượng trình độ nghe của bạn.", { exact: false }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Chuyển sang bước nói" }).click();

      // Bước 4: Bỏ qua bước nói
      await expect(page.getByRole("button", { name: "Bỏ qua bước nói" })).toBeVisible();
      await page.getByRole("button", { name: "Bỏ qua bước nói" }).click();

      // Bước 5: Kết quả + bài gợi ý + phản hồi vừa sức
      await expect(page.getByText("Trình độ nghe", { exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Bắt đầu học bài này" })).toBeVisible();
      await page.getByRole("button", { name: "Vừa sức" }).click();
      await expect(page.getByText("Cảm ơn phản hồi của bạn.")).toBeVisible();
      await captureViewports(page, "onboarding-step5", learnerErrors);

      // 3. Settings: thấy trình độ đã lưu và chỉnh tay được sang B2 + Thuyết trình
      await page.goto("/settings");
      await expect(page.getByRole("heading", { name: "Trình độ và mục tiêu" })).toBeVisible();
      await captureViewports(page, "settings-profile", learnerErrors);

      const listenGroup = page.getByRole("group", { name: "Trình độ nghe" });
      await listenGroup.getByRole("button", { name: "B2", exact: true }).click();
      await page.getByRole("button", { name: /Thuyết trình/ }).click();
      await page.getByRole("button", { name: "Lưu trình độ và mục tiêu" }).click();
      await expect(page.getByText("Đã lưu trình độ và mục tiêu học.")).toBeVisible();

      await page.reload();
      await expect(
        page.getByRole("group", { name: "Trình độ nghe" }).getByRole("button", { name: "B2", exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
    } finally {
      await withDb((db) => db.query("delete from public.placement_item"));
      await learnerCtx.close();
    }
  });
});
