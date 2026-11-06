import { expect, test, type Page } from "@playwright/test";
import { loginWithCode, runAdminRole, uniqueEmail } from "./helpers/auth";

test.setTimeout(90_000);

async function archivedCounter(page: Page) {
  const item = page.getByRole("listitem").filter({ has: page.getByText("Đã gỡ", { exact: true }) });
  const count = item.getByText(/^\d+$/);
  await expect(count).toBeVisible();
  return count;
}

// Badge trạng thái là <span>; chip lọc cùng chữ là <a>, nên lọc theo thẻ để tránh khớp hai phần tử.
const statusBadge = (page: Page, label: string) => page.locator("span", { hasText: new RegExp(`^${label}$`) });

test("admin gỡ bài, lưu checklist và xuất bản lại; người học không vào được", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const email = uniqueEmail("admin-review-publish");
  await loginWithCode(page, email);
  try {
    runAdminRole("grant", email);
    await page.goto("/admin/dashboard");
    const initialArchived = Number(await (await archivedCounter(page)).textContent());

    await page.goto("/admin/lessons?group=system");
    await expect(page.getByRole("navigation", { name: "Nhóm bài", exact: true }).getByRole("link", { name: "Trên hệ thống", exact: true })).toHaveAttribute("aria-current", "page");
    const table = page.getByRole("table");
    for (const slug of ["repeat-on-call-b1", "standup-delay-b1"]) await expect(table.getByText(slug, { exact: true })).toBeVisible();
    const filters = page.getByRole("navigation", { name: "Lọc theo trạng thái", exact: true });
    await filters.getByRole("link", { name: "Đã xuất bản", exact: true }).click();
    await expect(page).toHaveURL("http://localhost:8050/admin/lessons?group=system&status=published");
    for (const slug of ["repeat-on-call-b1", "standup-delay-b1"]) await expect(table.getByText(slug, { exact: true })).toBeVisible();
    await table.getByRole("row").filter({ has: page.getByText("standup-delay-b1", { exact: true }) }).getByRole("link").click();
    await expect(page).toHaveURL("http://localhost:8050/admin/lessons/system/standup-delay-b1");

    await page.getByRole("button", { name: "Gỡ bài", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Gỡ bài này khỏi Thư viện?", exact: true });
    await expect(dialog.getByRole("button", { name: "Hủy", exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: "Gỡ bài", exact: true }).click();
    await dialog.getByRole("button", { name: "Gỡ bài", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(statusBadge(page, "Đã gỡ")).toBeVisible();
    await page.goto("/admin/dashboard");
    await expect(await archivedCounter(page)).toHaveText(String(initialArchived + 1));

    await page.goto("/admin/lessons/system/standup-delay-b1");
    const publish = page.getByRole("button", { name: "Xuất bản", exact: true });
    await expect(publish).toBeDisabled();
    await expect(publish).toHaveAttribute("aria-describedby", "publish-blockers");
    await expect(page.getByText("Còn 6 mục checklist chưa đánh dấu.", { exact: true })).toBeVisible();
    const checkboxes = page.getByRole("group", { name: "Checklist kiểm duyệt", exact: true }).getByRole("checkbox");
    await expect(checkboxes).toHaveCount(6);
    for (const checkbox of await checkboxes.all()) await checkbox.check();
    // Unsaved edits must not enable publication.
    await expect(publish).toBeDisabled();
    await page.getByRole("button", { name: "Lưu checklist", exact: true }).click();
    await expect(page.getByText("Đã lưu checklist.", { exact: true })).toBeVisible();
    await expect(publish).toBeEnabled();
    await publish.click();
    await expect(statusBadge(page, "Đã xuất bản")).toBeVisible();
    const history = page.locator("section").filter({ has: page.getByRole("heading", { name: "Lịch sử trạng thái", exact: true }) });
    const changes = history.getByRole("listitem").filter({ hasText: email });
    await expect(changes).toHaveCount(2);
    await expect(changes.filter({ hasText: "Đã xuất bản → Đã gỡ" })).toHaveCount(1);
    await expect(changes.filter({ hasText: "Đã gỡ → Đã xuất bản" })).toHaveCount(1);
    await page.goto("/admin/dashboard");
    await expect(await archivedCounter(page)).toHaveText(String(initialArchived));

    // Trả checklist về trống để chạy lại test mà không cần db:reset.
    await page.goto("/admin/lessons/system/standup-delay-b1");
    for (const checkbox of await checkboxes.all()) await checkbox.uncheck();
    await page.getByRole("button", { name: "Lưu checklist", exact: true }).click();
    await expect(page.getByText("Đã lưu checklist.", { exact: true })).toBeVisible();

    await page.context().clearCookies();
    await loginWithCode(page, uniqueEmail("learner-review-denied"));
    await page.goto("/admin/lessons/system/standup-delay-b1");
    await expect(page).toHaveURL("http://localhost:8050/library?notice=no-admin");
  } finally { runAdminRole("revoke", email); }
});
