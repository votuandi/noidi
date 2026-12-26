import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { loginWithCode, uniqueEmail } from "./helpers/auth";

test.setTimeout(90_000);

async function saveFirstTwoVocabCards(page: Page) {
  await page.goto("/lesson/standup-delay-b1/learn");
  await expect(page.getByRole("heading", { name: "Từ vựng trước khi nghe", exact: true })).toBeVisible();

  // Save card 1
  const res1 = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/vocab" && r.status() === 204);
  await page.getByRole("button", { name: "Lưu vào sổ từ", exact: true }).click();
  await res1;

  // Go to card 2 and save it
  await page.getByRole("button", { name: "Tiếp", exact: true }).click();
  const res2 = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/vocab" && r.status() === 204);
  await page.getByRole("button", { name: "Lưu vào sổ từ", exact: true }).click();
  await res2;
}

test("sổ từ: xem danh sách, tìm kiếm, lọc, ôn audio-first (Quên quay lại sớm) và xóa từ", async ({ page }) => {
  mkdirSync("docs/work/E07-US02/screens", { recursive: true });
  const consoleErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => consoleErrors.push(err.message));

  const email = uniqueEmail("vocab-notebook");
  await loginWithCode(page, email);
  await saveFirstTwoVocabCards(page);

  // Navigate to Sổ từ via AppNav
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("link", { name: "Sổ từ" }).click();
  await expect(page).toHaveURL(/\/vocab$/);
  await expect(page.getByRole("heading", { name: "Sổ từ", exact: true })).toBeVisible();
  await expect(page.getByText("2 từ cần ôn hôm nay")).toBeVisible();

  // Capture 1280, 768, 375 screenshots of notebook list
  await page.screenshot({ path: "docs/work/E07-US02/screens/vocab-list-1280.png", fullPage: true });
  await page.setViewportSize({ width: 768, height: 900 });
  await page.screenshot({ path: "docs/work/E07-US02/screens/vocab-list-768.png", fullPage: true });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({ path: "docs/work/E07-US02/screens/vocab-list-375.png", fullPage: true });

  // Search works
  const search = page.getByRole("searchbox");
  await search.fill("finished");
  await expect(page.getByRole("heading", { name: "finished", exact: true })).toBeVisible();
  await search.fill("zzzz-not-found");
  await expect(page.getByText("Không tìm thấy từ phù hợp.")).toBeVisible();
  await page.getByRole("button", { name: "Xóa bộ lọc", exact: true }).click();
  await expect(page.getByRole("heading", { name: "finished", exact: true })).toBeVisible();

  // Start review session
  await page.getByRole("button", { name: "Ôn ngay (2 thẻ)", exact: true }).click();
  await expect(page.getByText("Nghe câu ngữ cảnh và tự nhớ nghĩa")).toBeVisible();
  // Front must not reveal term
  await expect(page.getByText("finished", { exact: true })).toHaveCount(0);
  await page.screenshot({ path: "docs/work/E07-US02/screens/vocab-review-front-375.png", fullPage: true });

  // Flip card 1
  await page.getByRole("button", { name: "Lật thẻ xem nghĩa", exact: true }).click();
  await expect(page.getByRole("button", { name: /Quên/ })).toBeVisible();
  await page.screenshot({ path: "docs/work/E07-US02/screens/vocab-review-back-375.png", fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: "docs/work/E07-US02/screens/vocab-review-back-1280.png", fullPage: true });

  // Rate "Quên" -> card requeued in session (queue grows from 2 to 3)
  const review1 = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/vocab/review" && r.status() === 200);
  await page.getByRole("button", { name: /Quên/ }).click();
  await review1;
  await expect(page.getByText("Thẻ 2/3")).toBeVisible();

  // Back to notebook and delete a word
  await page.getByRole("button", { name: "Quay lại sổ từ", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sổ từ", exact: true })).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  const delRes = page.waitForResponse((r) => r.request().method() === "DELETE" && r.status() === 204);
  await page.getByRole("button", { name: /Xóa .* khỏi sổ từ/ }).first().click();
  await delRes;
  await expect(page.getByText("Tổng cộng 1 từ đã lưu")).toBeVisible();

  expect(consoleErrors).toEqual([]);
});
