## E04-US06 · Admin: cài đặt AI và bộ kiểm thử chấm tóm tắt

Story: [E04-US06](https://github.com/votuandi/noidi/blob/story/e04-us06-admin-cai-dat-ai-va-bo-kiem-thu-cham/docs/plan/stories/E04-US06.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e04-us06-admin-cai-dat-ai-va-bo-kiem-thu-cham/docs/work/E04-US06/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e04-us06-admin-cai-dat-ai-va-bo-kiem-thu-cham/docs/work/E04-US06/cooking.md)

### Tóm tắt

Thêm trang **Cài đặt AI** (`/admin/settings/ai`, gắn trên menu trái quản trị) cho phép admin cấu hình nhà cung cấp/model/effort mặc định cho **Sinh nội dung** (áp dụng cho tab Kịch bản, Chú thích, Bài test; vẫn cho đổi từng lượt) và chọn model **Chấm tóm tắt** sau khi chạy nền bộ kiểm thử 20 bài tóm tắt mẫu × 3 lần đạt ngưỡng (chênh lệch ≤ 5 điểm và 0 lỗi schema). Cài đặt, lịch sử đổi model, kết quả kiểm thử và thống kê 7 ngày (không chứa nội dung người học) được lưu trong 4 bảng Postgres mới bật RLS chỉ `is_admin()`.

### Tiêu chí chấp nhận

- [x] Cài đặt lưu trong DB, chỉ admin đọc/ghi (RLS hoặc kiểm tra server); có giá trị mặc định khi bảng trống — `db/migrations/20261218213000_ai_settings.sql`, pgTAP `db/tests/14_ai_settings.test.sql` (21/21 xanh), `src/features/admin/ai-settings.test.ts`.
- [x] Chỉ hiện nhà cung cấp có khóa ở môi trường đang chạy; không bao giờ hiện hay gửi giá trị khóa — `listAvailableAiProviders()` trong `src/lib/llm/providers.ts` + `providers.test.ts` & `benchmark/route.test.ts`.
- [x] Bộ kiểm thử dùng 20 bài tóm tắt mẫu trong repo, chạy nền, lưu kết quả từng lần chạy kèm model — `POST/GET /api/admin/ai-settings/benchmark` dùng `after()` của Next.js 16.4 + `runSummaryBenchmark` (concurrency 4) + `benchmark/route.test.ts`.
- [x] Đổi model chấm ghi lịch sử (ai, khi nào, từ model nào sang model nào) — `activateSummaryModelAction` kiểm `benchmarkRunId` đạt ngưỡng từ DB, upsert `ai_setting` và ghi `ai_setting_event` (`actions.test.ts`).
- [x] Thống kê không chứa nội dung người học viết — `public.summary_grade_log` không có cột `user_id`/`text`/`feedback`/`rubric` (kiểm bằng pgTAP + `summary-grade/route.test.ts`).
- [x] Người học nộp tóm tắt tiếp theo thì `summary_attempt.model` ghi model mới — `POST /api/summary-grade` đọc model từ `getActiveSummaryLlmConfig()` (`summary-grade/route.test.ts`).

### Cách kiểm thử

```bash
npm run db:start
npm run db:check
node scripts/agents/verify.mjs
NOIDI_LLM_FAKE=1 npm run dev
# Đăng nhập admin → mở /admin/settings/ai:
# 1. Xem ô thống kê 7 ngày (không có nội dung người học).
# 2. Đổi cấu hình Sinh nội dung và bấm "Lưu mặc định".
# 3. Ở mục Chấm tóm tắt, chọn provider/model rồi bấm "Chạy bộ kiểm thử" → xem tiến độ nền và bảng 20 bài × 3 lần.
# 4. Khi đạt ngưỡng (≤ 5 điểm, 0 lỗi schema), bấm "Dùng model này" → kiểm tra lịch sử đổi model.
```

### Giao diện

- Đã kiểm tra `/admin/settings/ai` và menu trái **Cài đặt AI** bằng Playwright MCP ở 375 / 768 / 1280 px (`NOIDI_LLM_FAKE=1`): 0 tràn ngang, 0 lỗi network, 0 input thiếu label, 0 vùng chạm < 44 px, đi trọn luồng chạy benchmark nền và đổi model.
- Đã sửa 2 phát hiện từ kiểm tra UI: chạy tuần tự truy vấn trên cùng `pg.Client` trong `getAiSettingsPageData` (tránh `pg` `DeprecationWarning`) và tách tiêu đề bảng 20 bài ra ngoài vùng cuộn ngang để không bị cắt ở 375 px.

### Thay đổi dữ liệu / môi trường

- Migration: có — `db/migrations/20261218213000_ai_settings.sql` (4 bảng `ai_setting`, `summary_benchmark_run`, `ai_setting_event`, `summary_grade_log` kèm RLS chỉ `is_admin()`, pgTAP `14_ai_settings.test.sql` và `src/lib/db/types.ts`).
- Biến môi trường mới: không (tái sử dụng `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `NOIDI_LLM_FAKE`, `NOIDI_SUMMARY_*`, `NOIDI_LLM_*`).

### Rủi ro và việc còn lại

- Trên Vercel Hobby, `after()` có giới hạn thời gian thực thi (60s); bộ kiểm thử đã chạy song song `concurrency = 4` (~15 đợt cho 60 lời gọi) và tự hết hạn lượt treo sau 10 phút.
- Phần **Chấm phát âm** trên `/admin/settings/ai` thuộc E06-US01 / E06-US02.

### Trước khi merge

- [ ] Đã xem link preview
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

- **Verdict:** `approved` (2 vòng; 7/7 phát hiện vòng 1 đã được sửa sạch, 0 blocker / 0 major / 0 minor / 0 nit còn lại).
- Chi tiết: [review.md](https://github.com/votuandi/noidi/blob/story/e04-us06-admin-cai-dat-ai-va-bo-kiem-thu-cham/docs/work/E04-US06/review.md).
