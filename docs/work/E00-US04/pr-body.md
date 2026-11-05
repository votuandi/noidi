## E00-US04 · Đo lường hành vi và theo dõi lỗi

Story: [E00-US04](https://github.com/votuandi/noidi/blob/story/e00-us04-do-luong-hanh-vi-va-theo-doi-loi/docs/plan/stories/E00-US04.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e00-us04-do-luong-hanh-vi-va-theo-doi-loi/docs/work/E00-US04/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e00-us04-do-luong-hanh-vi-va-theo-doi-loi/docs/work/E00-US04/cooking.md)

### Tóm tắt

PR này dựng hạ tầng đo lường:

- **PostHog (EU):** nhận 7 sự kiện học qua `track()` có kiểu chặt. Bộ lọc runtime chỉ giữ thuộc tính dạng enum hoặc số; autocapture và session replay đều tắt.
- **Sentry:** bắt lỗi client, server và lỗi render gốc, gắn release `noidi@<version>+<sha7>`.
- **Script dashboard:** tạo dashboard PostHog 3 biểu đồ (phút học theo ngày, phễu các bước, điểm trung bình theo tuần). Phút học lấy từ `active_ms` do `createActiveTimer()` đếm, dừng khi tab ẩn.
- **Trang `/dev/telemetry`:** tắt ở production; bắn sự kiện mẫu và gây lỗi thử.

Luồng học chưa có, nên các story E03–E05 sẽ gọi `track()` ở luồng thật.

### Tiêu chí chấp nhận

- [x] **Ghi đủ 7 sự kiện kèm thuộc tính:** có `catalog.test.ts` và `track.test.ts`; trang dev bắn từng sự kiện và hai phiên mẫu.
- [x] **Dashboard 3 biểu đồ:** có `dashboard-spec.test.ts` và `active-timer.test.ts`; script chạy idempotent (đã thử với API giả lập).
- [x] **Lỗi client và server vào Sentry kèm release:** có `release.test.ts` và `sentry-options.test.ts`; hai nút lỗi trên trang dev đã kiểm, server trả 500.
- [x] **Không gửi audio, tóm tắt hay đáp án:** bộ lọc bỏ khóa lạ và chuỗi tự do; `before_send` chặn sự kiện ngoài danh mục; Sentry không gửi PII và xóa `request.data`.
- [ ] **Kiểm với tài khoản thật:** sự kiện hiện trong PostHog, issue hiện trong Sentry, dashboard tạo được. Chưa làm vì chưa có tài khoản (xem bên dưới).

### Cách kiểm thử

```bash
npm install
npm run check && npm run build      # chạy được khi không có khóa
# Có tài khoản: điền NEXT_PUBLIC_POSTHOG_KEY, NEXT_PUBLIC_SENTRY_DSN vào .env.local
npm run dev                         # mở http://localhost:8050/dev/telemetry
# bấm 7 nút sự kiện, "Gửi phiên học trọn vẹn", "Gửi phiên bỏ dở sau bước nghe", 2 nút lỗi
npm run analytics:dashboard         # cần POSTHOG_PERSONAL_API_KEY, POSTHOG_PROJECT_ID
```

Hướng dẫn tạo tài khoản và cài đặt dự án (bỏ IP): `docs/context/analytics.md`.

### Giao diện

`/dev/telemetry` đã kiểm bằng Playwright ở 375, 768 và 1280 px, đạt và không lệch spec. Console chỉ có 2 lỗi thử có chủ đích. Chưa kiểm thứ tự Tab bằng bàn phím và chưa kiểm `global-error`.

### Thay đổi dữ liệu / môi trường

- **Migration:** không có.
- **Gói mới:** `@sentry/nextjs@11.8.0`, `posthog-js@1.438.13`.
- **Biến môi trường mới** (đã thêm vào `.env.example`):
  - `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `NEXT_PUBLIC_SENTRY_DSN`
  - `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` (chỉ dùng lúc build)
  - `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID`, `POSTHOG_API_HOST` (chỉ dùng cho script)
- **`next.config.ts`:** thêm rewrites `/ingest` sang PostHog EU, Sentry `tunnelRoute: "/monitoring"` và `withSentryConfig`. Source map chỉ upload khi có `SENTRY_AUTH_TOKEN`.

### Rủi ro và việc còn lại

- Định dạng query insight của PostHog API mới chỉ thử với API giả lập; cần chạy thật một lần.
- Sentry vẫn import tĩnh, vì Turbopack không có `excludeTracing`. Chưa đo mức tăng so với bản trước khi có telemetry.
- `proxy.ts` ở E00-US02 phải loại `/ingest` và `/monitoring` khỏi `matcher`.
- Lọc dashboard theo `app_env = production` và thông báo dữ liệu cá nhân trước beta là việc của E08.

### Trước khi merge

- [ ] CI xanh (`web`, `pipeline`). Không merge khi CI đỏ.

### Review

**approved** sau 3 vòng (`story-reviewer`; vòng 3 do bạn đồng ý thêm). Chi tiết: [`review.md`](https://github.com/votuandi/noidi/blob/story/e00-us04-do-luong-hanh-vi-va-theo-doi-loi/docs/work/E00-US04/review.md).

- **Vòng 1:** 1 major (bundle) và 5 minor. Đã sửa: PostHog tải sau khi có khóa (JS trang chủ 404 → 303 KB gzip), `before_send` lọc cả giá trị, cắt query/hash khỏi URL, bỏ tracing Sentry, trang dev đóng mặc định ở bản build production.
- **Vòng 2:** 1 blocker (`before_send` vứt mất `token` và `distinct_id`, nên PostHog từ chối sự kiện). Đã sửa, kèm hàng đợi 20 sự kiện trong lúc PostHog đang tải.
- **Vòng 3:** đạt, không có phát hiện mới.
- **Hoãn #6:** kiểm với tài khoản PostHog/Sentry thật.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
