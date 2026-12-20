import { expect, test } from "@playwright/test";
import { encodeWav16kMono } from "../../src/lib/scoring/wav";
import { loginWithCode, runAdminRole, uniqueEmail } from "./helpers/auth";
import { withDb } from "./helpers/db";

test.use({
  viewport: { width: 1280, height: 800 },
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
    ],
  },
});

test.setTimeout(90_000);

function buildSampleWavBuffer(seconds = 1.2): Buffer {
  const sampleCount = Math.floor(16_000 * seconds);
  const samples = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    samples[i] = Math.sin((2 * Math.PI * 220 * i) / 16_000) * 0.25;
  }
  return Buffer.from(encodeWav16kMono(samples, 16_000));
}

test.describe("E06-US03 · Mẹo sửa lỗi bằng tiếng Việt", () => {
  let originalExplainVi: string | null = null;
  let originalSpeechProvider: string | null | undefined = undefined;
  let hadAiSettingRow = false;
  let ruleId: string | null = null;
  const adminEmail = uniqueEmail("e06-us03-admin");

  test.beforeAll(async () => {
    await withDb(async (client) => {
      const ruleRes = await client.query<{ id: string; explain_vi: string }>(
        `select id, explain_vi from public.vn_error_rule where slug = 'missing-final-s' limit 1`,
      );
      const row = ruleRes.rows[0] ?? null;
      if (row) {
        ruleId = row.id;
        originalExplainVi = row.explain_vi;
      }

      const aiRes = await client.query<{ speech_provider: string | null }>(
        `select speech_provider from public.ai_setting where id = 1 limit 1`,
      );
      if (aiRes.rows[0]) {
        hadAiSettingRow = true;
        originalSpeechProvider = aiRes.rows[0].speech_provider;
        await client.query(
          `update public.ai_setting set speech_provider = 'fake' where id = 1`,
        );
      } else {
        hadAiSettingRow = false;
        await client.query(
          `insert into public.ai_setting
             (id, content_provider, content_model, content_effort, summary_provider, summary_model, speech_provider)
           values (1, 'anthropic', 'claude-opus-5-5', 'medium', 'anthropic', 'claude-sonnet-4-5', 'fake')`,
        );
      }
    });
  });

  test.afterAll(async () => {
    await withDb(async (client) => {
      if (ruleId && originalExplainVi !== null) {
        await client.query(
          `update public.vn_error_rule set explain_vi = $1 where id = $2`,
          [originalExplainVi, ruleId],
        );
      }
      if (hadAiSettingRow) {
        await client.query(
          `update public.ai_setting set speech_provider = $1 where id = 1`,
          [originalSpeechProvider ?? null],
        );
      } else {
        await client.query(`delete from public.ai_setting where id = 1`);
      }
    });
  });

  test("người học chấm 'He works on Tuesday' thấy thẻ lỗi /s/, luyện câu ngắn, admin sửa giải thích phản ánh ngay", async ({
    page,
  }) => {
    test.skip(
      !ruleId,
      "Chưa seed bộ luật vn_error_rule (chạy npm run db:seed:error-rules trước).",
    );

    // 1. Đăng nhập và cấp quyền admin để kiểm tra cả luồng người học và /admin/error-rules
    await loginWithCode(page, adminEmail);
    runAdminRole("grant", adminEmail);

    const wavBuffer = buildSampleWavBuffer(1.2);

    // 2. Mở /dev/scoring, nhập câu "He works on Tuesday", nạp WAV và chấm
    await page.goto("/dev/scoring");
    await page.locator("#reference-text").fill("He works on Tuesday");
    await page.locator('input[type="file"][accept*="wav"]').setInputFiles({
      name: "works.wav",
      mimeType: "audio/wav",
      buffer: wavBuffer,
    });
    await page.getByRole("button", { name: "Chấm điểm", exact: true }).click();

    // Xác nhận thấy thẻ lỗi "Lỗi: thiếu âm cuối /s/ trong works"
    const tipSection = page.getByRole("region", { name: "Mẹo sửa lỗi cho câu này" });
    await expect(tipSection).toBeVisible({ timeout: 15_000 });
    const ruleButton = tipSection.getByRole("button", {
      name: /Lỗi: thiếu âm cuối \/s\/ trong works/i,
    });
    await expect(ruleButton).toBeVisible();

    // 3. Bấm mở thẻ → kiểm tra giải thích, mẹo khẩu hình, cặp từ tối thiểu, 3 câu luyện
    await ruleButton.click();
    await expect(ruleButton).toHaveAttribute("aria-expanded", "true");
    await expect(tipSection.getByText("Cách đặt lưỡi và môi")).toBeVisible();
    await expect(tipSection.getByText("Nghe cặp từ tối thiểu")).toBeVisible();
    await expect(tipSection.getByText("work", { exact: true }).first()).toBeVisible();
    await expect(tipSection.getByText("Luyện 3 câu ngắn")).toBeVisible();
    await expect(tipSection.getByText("Đã luyện 0/3 câu")).toBeVisible();

    // Ghi âm và chấm câu luyện #1 ngay trong thẻ
    const drillRecordBtn = tipSection.getByRole("button", { name: "Ghi âm", exact: true }).first();
    await drillRecordBtn.click();
    const stopAndScoreBtn = tipSection.getByRole("button", { name: "Dừng & chấm", exact: true });
    await expect(stopAndScoreBtn).toBeVisible();
    await page.waitForTimeout(450);
    await stopAndScoreBtn.click();

    await expect(tipSection.getByText("Đã luyện 1/3 câu")).toBeVisible({ timeout: 15_000 });
    await expect(tipSection.getByText(/\/100/)).toBeVisible();

    // 4. Kiểm tra matches_7d >= 1 và sửa giải thích ở /admin/error-rules
    const matchCount = await withDb(async (client) => {
      const res = await client.query<{ n: number }>(
        `select count(*)::int as n
         from public.vn_error_rule_match_log
         where rule_id = $1 and matched_at >= now() - interval '7 days'`,
        [ruleId],
      );
      return res.rows[0]?.n ?? 0;
    });
    expect(matchCount).toBeGreaterThanOrEqual(1);

    const updatedExplain =
      "Âm /s/ cuối giúp phân biệt số ít và số nhiều trong tiếng Anh. Bạn hãy xì nhẹ hơi ở cuối từ nhé.";

    await page.goto("/admin/error-rules");
    await page.getByRole("button", { name: /Thiếu âm cuối \/s\//i }).first().click();
    const explainField = page.locator("#rule-explain");
    await expect(explainField).toBeVisible({ timeout: 15_000 });
    await explainField.fill(updatedExplain);
    await explainField.locator("xpath=ancestor::form").locator('button[type="submit"]').click();
    await expect(page.getByText(/đã lưu|cập nhật/i).first()).toBeVisible({ timeout: 10_000 });

    // 5. Quay lại /dev/scoring, chấm lại "He works on Tuesday" → thấy giải thích mới
    await page.goto("/dev/scoring");
    await page.locator("#reference-text").fill("He works on Tuesday");
    await page.locator('input[type="file"][accept*="wav"]').setInputFiles({
      name: "works-2.wav",
      mimeType: "audio/wav",
      buffer: wavBuffer,
    });
    await page.getByRole("button", { name: "Chấm điểm", exact: true }).click();

    const refreshedTip = page.getByRole("region", { name: "Mẹo sửa lỗi cho câu này" });
    await expect(refreshedTip).toBeVisible({ timeout: 15_000 });
    await refreshedTip
      .getByRole("button", { name: /Lỗi: thiếu âm cuối \/s\/ trong works/i })
      .click();
    await expect(refreshedTip.getByText(updatedExplain)).toBeVisible();
  });
});
