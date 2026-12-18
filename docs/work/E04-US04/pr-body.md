## E04-US04 · Tóm tắt bài và chấm bằng AI

Story: [E04-US04](https://github.com/votuandi/noidi/blob/story/e04-us04-tom-tat-bai-va-cham-bang-ai/docs/plan/stories/E04-US04.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e04-us04-tom-tat-bai-va-cham-bang-ai/docs/work/E04-US04/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e04-us04-tom-tat-bai-va-cham-bang-ai/docs/work/E04-US04/cooking.md)

### Tóm tắt

Mở khóa phần **Tóm tắt** trong bước Bài test cho người học: chọn ngôn ngữ (`vi` / `en`), viết tóm tắt (tối thiểu 10 từ) và được AI chấm từ server qua adapter đa nhà cung cấp (`anthropic`, `openai`, `gemini`, `fake`). Server tự tính điểm theo rubric 60/20/20 (tiếng Việt quy đổi từ 80 → 100), bảo vệ bài viết khỏi prompt injection, giới hạn 10 lượt/ngày/người và lưu `summary_attempt` kèm tên model. Bổ sung khung **Làm thử** (kèm JSON rubric, không trừ lượt) trong tab Bài test của Admin và bộ kiểm thử ổn định 20 bài tóm tắt mẫu × 3 lần.

### Tiêu chí chấp nhận

- [x] Rubric 60đ ý chính (theo trọng số từng ý), 20đ độ chính xác, 20đ ngôn ngữ (chỉ khi `en`; `vi` quy đổi thang 100 từ 80đ đầu) — `src/features/tests/summary.test.ts`
- [x] Gọi LLM từ server qua adapter đa nhà cung cấp (`anthropic`, `openai`, `gemini`, `fake`), JSON đúng schema, sai schema thử lại 1 lần rồi báo lỗi thân thiện — `src/lib/llm/providers.test.ts`, `src/features/tests/summary.test.ts`, `src/app/api/summary-grade/route.test.ts`
- [x] Bộ kiểm thử 20 bài tóm tắt mẫu: chấm 3 lần mỗi bài, chênh lệch ≤ 5 điểm — `src/features/tests/summary-benchmark.json`, `summary-benchmark.test.ts`, `scripts/summary-benchmark.mjs` (`maxDiff = 0`, `schemaErrors = 0`)
- [x] Nội dung người học luôn xử lý như dữ liệu (`<learner_summary>` + thoát thẻ đóng + tách `system`/`user`), không như chỉ dẫn cho model — `src/features/tests/summary.test.ts`, `summary-benchmark.test.ts`
- [x] Giới hạn 10 lần chấm/ngày/người (theo timezone profile + khóa đồng thời `inFlight`); lưu `summary_attempt` kèm `model` — `src/app/api/summary-grade/route.test.ts`
- [x] Tóm tắt dưới 10 từ bị từ chối với hướng dẫn viết thêm, không tốn lượt chấm — `src/features/tests/summary.test.ts`, `src/app/api/summary-grade/route.test.ts`, kiểm tra Playwright UI
- [x] Admin tab Bài test → phần Tóm tắt có **Làm thử** xem điểm và JSON rubric, không trừ lượt — `src/app/api/admin/summary-grade/route.test.ts`, `SummaryTryPanel`

### Cách kiểm thử

```bash
node scripts/agents/verify.mjs
NOIDI_LLM_FAKE=1 NOIDI_SUMMARY_PROVIDER=fake node scripts/summary-benchmark.mjs
NOIDI_LLM_FAKE=1 NOIDI_SUMMARY_PROVIDER=fake NOIDI_ADMIN_PIPELINE=1 npm run dev
# 1. Đăng nhập người học → /lesson/standup-delay-b1/learn → Bài test → Tóm tắt
#    - Nhập 5 từ → bấm Nộp → báo lỗi thiếu từ, không trừ lượt (giữ 10/10)
#    - Nhập >= 10 từ → bấm Nộp → nhận điểm từng ý chính, nhận xét tiếng Việt, bản sửa nhẹ, mở "Xem bài mẫu"
# 2. Đăng nhập admin → /admin/lessons/standup-delay-b1/preview → Bài test → Tóm tắt (không trừ lượt)
#    hoặc tab Bài test của bài local → phần Đề tóm tắt → bấm "Làm thử" để xem điểm & JSON rubric
```

### Giao diện

Đã kiểm tra bằng Playwright ở 375 / 768 / 1280 px trên `/lesson/standup-delay-b1/learn` (tab Tóm tắt: mặc định, lỗi <10 từ, kết quả + mở bài mẫu) và `/admin/lessons/standup-delay-b1/preview`: 0 tràn ngang, 0 vùng chạm < 44 px, 0 lỗi console / failed request. Đã khắc phục thêm 3 điểm minor sau kiểm tra UI (giữ viền focus `3px tangerine` toàn cục, `tabular-nums` cho bộ đếm, điều hướng `ArrowLeft`/`ArrowRight` cho radiogroup ngôn ngữ).

### Thay đổi dữ liệu / môi trường

- Migration: không (dùng bảng `public.summary_attempt` có sẵn).
- Biến môi trường mới: `NOIDI_SUMMARY_PROVIDER`, `NOIDI_SUMMARY_MODEL` (đã thêm vào `.env.example`; dùng chung khóa `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY` và `NOIDI_LLM_FAKE` hiện có).

### Rủi ro và việc còn lại

- Độ ổn định điểm trên model thật cần chạy thêm `scripts/summary-benchmark.mjs` khi bật khóa thật; story kế tiếp **E04-US06** sẽ đưa bộ kiểm thử 20 bài này lên giao diện `/admin/settings/ai` để chọn và đổi model chấm lưu trong DB.
- Cảnh báo từ Next.js 16.4.3 khi build: khuyến nghị nâng cấp bảo mật (`next upgrade --agent=security`) ở PR riêng ngoài phạm vi story.

### Trước khi merge

- [ ] Đã xem link preview
- [ ] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

- **Verdict:** `approved` (vòng 1 · `story-reviewer` ngữ cảnh sạch) — 0 blocker, 0 major, 4 minor, 2 nit. Xem chi tiết tại [review.md](https://github.com/votuandi/noidi/blob/story/e04-us04-tom-tat-bai-va-cham-bang-ai/docs/work/E04-US04/review.md).
