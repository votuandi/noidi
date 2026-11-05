# Đo lường và theo dõi lỗi

PostHog EU nhận sự kiện học; Sentry nhận lỗi client/server. Thiếu khóa thì SDK tương ứng tắt. Danh mục và luật giá trị chuẩn nằm tại `src/lib/analytics/catalog.ts`; không tạo tên sự kiện ngoài danh mục.

## Thiết lập tài khoản

1. Tạo tài khoản tại https://eu.posthog.com, tạo project NóiĐi ở EU và lấy project API key. Trong cài đặt project, bật **Discard client IP data**; cấu hình SDK không thay thế được cài đặt này.
2. Tạo tài khoản tại https://sentry.io, tạo organization và project Next.js, lấy DSN. Tạo auth token có quyền upload source map cho project; chỉ cung cấp token lúc build. Không bật tracing hoặc session replay.
3. Điền biến từ `.env.example` vào `.env.local` (local) hoặc môi trường triển khai. Không commit khóa thật.

## Biến môi trường

| Biến | Nơi dùng |
| --- | --- |
| `NEXT_PUBLIC_POSTHOG_KEY` | Project key công khai; rỗng thì tắt PostHog |
| `NEXT_PUBLIC_POSTHOG_HOST` | Công khai, mặc định `/ingest`, proxy tới PostHog EU |
| `NEXT_PUBLIC_SENTRY_DSN` | DSN công khai; rỗng thì tắt Sentry |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | Chỉ build/upload source map; thiếu token thì không upload |
| `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID`, `POSTHOG_API_HOST` | Chỉ script dashboard; host mặc định `https://eu.posthog.com` |

Không bao giờ đặt tiền tố `NEXT_PUBLIC_` cho `SENTRY_AUTH_TOKEN` hoặc `POSTHOG_PERSONAL_API_KEY`. `NEXT_PUBLIC_APP_RELEASE` và `NEXT_PUBLIC_APP_ENV` được sinh trong `next.config.ts` từ version/SHA và `VERCEL_ENV`; môi trường ngoài Vercel mặc định `local`.

## Dashboard và kiểm tra

Tạo personal API key PostHog với scope `dashboard:write`, `insight:write`, `project:read`, rồi chạy:

```sh
npm run analytics:dashboard
```

Script tạo hoặc cập nhật dashboard **NóiĐi · Học tập** cùng ba insight; chạy lại không tạo bản sao theo tên. Chỉ chạy khi có mạng và tài khoản thật. Khi có production, lọc `app_env = production` để tách dữ liệu thử.

Ở local/preview/development, mở `/dev/telemetry`: gửi bảy sự kiện và hai phiên mẫu, kiểm tra PostHog Activity; gây lỗi client/server, kiểm tra issue Sentry và release. Trang và route lỗi thử đóng mặc định: chỉ mở khi `appEnv` là `preview`/`development`, hoặc `local` mà chạy `npm run dev`; bản `next build` local và production trả 404. PostHog cắt query/hash khỏi URL trong `before_send`, nên mã đăng nhập (`?code=`, `#access_token=`) không vào PostHog. Kiểm tra source map bằng một build có token bên ngoài sandbox.

## Gắn vào luồng học ở story sau

```ts
import { createActiveTimer } from "@/lib/analytics/active-timer";
import { track } from "@/lib/analytics/track";

const timer = createActiveTimer();
// Khi hoàn thành bước; stop() cũng hủy listener visibilitychange.
track("step_completed", {
  lesson_slug: "dev-sample", lesson_version: 1,
  step: "listen", active_ms: timer.stop(),
});
```

Tạo timer khi bắt đầu bước và gọi `stop()` cả khi rời bước. Timer chỉ đếm lúc tab hiện, tối đa bốn giờ. Không cộng thêm `lesson_completed.active_ms` vào phút học: dashboard cộng `step_completed.active_ms`. Không bao giờ truyền chữ người học, đáp án, tóm tắt, transcript, audio, email hoặc tên vào telemetry. `identifyUser` chỉ nhận UUID; việc gọi khi đăng nhập thuộc story sau.

PostHog tải lười sau khi trang chạy; `track()` gọi trong lúc đó được giữ tối đa 20 sự kiện rồi gửi khi PostHog sẵn sàng, nên `lesson_started` lúc vào thẳng trang bài không bị mất. PostHog tắt autocapture, replay, thu thập lỗi và hiệu năng; bộ lọc runtime bỏ thuộc tính ngoài schema; `before_send` kiểm lại giá trị và giữ `token`, `distinct_id` mà SDK cần. Sentry bỏ request body/cookie/authorization, chỉ giữ `user.id`, bỏ breadcrumb console/input. Không đưa dữ liệu cá nhân vào thông báo lỗi.

Khi thêm `proxy.ts`, phải loại `/ingest` và `/monitoring` khỏi `matcher` để proxy telemetry không mắc vào luồng đăng nhập.

Trước beta (E08), chốt thông báo quyền riêng tư, cơ sở thu thập/đồng ý, thời hạn lưu, người có quyền truy cập và quy trình xóa dữ liệu theo UUID. Rà soát payload thực tế và cài đặt bỏ IP trước khi nhận người dùng thật.
