---
id: E01-US08
status: approved
updated: 2026-11-06
---

# Plan · E01-US08 · Khung Admin CMS: dashboard và menu trái

## 1. Hiểu story

Admin cần một khu quản trị cố định: menu trái + tiêu đề + breadcrumb + vùng nội dung, để mọi story quản trị sau chỉ thêm một mục menu và một trang con. Story này làm khung và hai trang chỉ đọc: **Tổng quan** (số bài trên DB theo trạng thái, danh sách bài đang sản xuất trong `content/lessons/`, link PostHog/Sentry) và **Bài học** (bảng bài đang sản xuất, xem brief + kịch bản từng bài). Sau story, admin đăng nhập, vào `/admin` là thấy ngay tình hình nội dung trong dưới 10 giây; người học vẫn bị chặn như E00-US02.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/app/admin/page.tsx` | Trang tạm "Khu quản trị đang được xây", gọi `requireAdmin("/admin")`, có `robots noindex` | Thay bằng redirect sang `/admin/dashboard` |
| `src/lib/auth/session.ts` | DAL `getCurrentUser()` (cache, `connection()`), `requireUser`, `requireAdmin(nextPath)` | Mọi trang và hàm đọc dữ liệu admin gọi `requireAdmin` |
| `src/lib/auth/actions.ts` | Server action `signOut()` | Nút "Đăng xuất" ở chân menu |
| `src/lib/supabase/server.ts` | `createServerSupabaseClient()` (khóa publishable + phiên) | Đếm bài theo trạng thái qua RLS |
| `src/proxy.ts` | Matcher đã có `/admin/:path*` (chặn lạc quan khi chưa đăng nhập) | Không đổi |
| `src/components/app/account-menu.tsx` | Menu tài khoản có link "Quản trị" → `/admin`; mẫu Esc/bấm ra ngoài/trả focus | Mẫu tham khảo cho ngăn kéo |
| `src/content/auth.ts` | Chuỗi `app.admin`, `adminDescription`… | Chuỗi admin mới để ở `src/content/admin.ts`; dọn chuỗi tạm không còn dùng |
| `supabase/migrations/20261103120100_rls_and_storage.sql` | `lesson`, `lesson_content` chỉ có policy đọc bài `published` | Thêm policy đọc cho admin |
| `supabase/migrations/20261105120000_auth_profile_admin.sql` | `admin_user`, RPC `is_admin()` (security definer, chỉ `authenticated`) | Dùng trong policy mới |
| `content/lessons/<slug>/` | `brief.yaml`, `script.json` (`status` draft/approved + `approval.sha256`), `script.md` — 3 bài | Nguồn danh sách "Đang sản xuất" |
| `pipeline/src/noidi_pipeline/lesson/approval.py` | `content_hash()` (sha256 JSON sort_keys, separators `,` `:`, `ensure_ascii=False`, bỏ `status`, `approval`), `approval_state()` → draft/approved/modified | Viết lại tương đương trong TS |
| `tests/e2e/e00-us02-auth.spec.ts` | Kiểm tra admin vào `/admin` thì URL giữ `/admin` | Sửa thành `/admin/dashboard` |
| `.env.example` | `NOIDI_CONTENT_DIR=content/lessons` | Thêm 2 biến URL dashboard |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Chọn story khi `next` đề xuất E08-US01 | E01-US08 — code E00-US02 đã merge (PR #10), chỉ PR #11 đánh dấu done chưa merge | Bạn |
| 2 | Admin đọc mọi trạng thái của `lesson` thế nào | Migration thêm policy SELECT `using ((select public.is_admin()))` cho `lesson` và `lesson_content`, có test pgTAP. Web không dùng khóa secret | Bạn |
| 3 | Đọc `brief.yaml` | Thêm gói `yaml` (chỉ import ở server) | Bạn |
| 4 | Mấy trạng thái kịch bản | 3: Nháp · Đã duyệt · Đã sửa sau duyệt — tính hash như `approval.py`, test đối chiếu với Python | Bạn |
| 5 | URL PostHog/Sentry | `NOIDI_ADMIN_POSTHOG_URL`, `NOIDI_ADMIN_SENTRY_URL` (server, không bí mật, chỉ nhận `https:`); thiếu → hiện "Chưa cấu hình", không link | Bạn |
| 6 | Kiểm quyền ở layout hay trang | Ở **trang và hàm đọc dữ liệu** (DAL); layout chỉ gọi `requireAdmin` để lấy email cho chân menu. Lý do: layout không render lại khi điều hướng (`node_modules/next/dist/docs/01-app/02-guides/authentication.md` mục "Layouts and auth checks") | Suy ra từ docs Next |
| 7 | `/admin` chuyển hướng bằng gì | `src/app/admin/page.tsx` gọi `redirect("/admin/dashboard")`; trang đích tự kiểm quyền, nên người học vẫn bị đẩy về `/library?notice=no-admin` | Suy ra |
| 8 | Ngăn kéo dưới 1024 px | Phần tử `<dialog>` gốc với `showModal()`: Esc, bẫy focus, trả focus về nút ☰ do trình duyệt lo; bấm nền tối đóng; tự đóng khi đổi trang. Không thêm thư viện | Suy ra (AC + không thêm thư viện) |
| 9 | "Bước hiện tại" của bài đang sản xuất | Suy từ file có trong thư mục: chỉ `brief.yaml` → "Brief"; có `script.json` → "Kịch bản · <trạng thái>". Hàm một chỗ để story sau (audio, chú thích…) thêm bước | Suy ra từ story + pipeline |
| 10 | "Cập nhật lần cuối" | `mtime` lớn nhất trong các file của thư mục bài, hiển thị theo giờ Việt Nam (`Asia/Ho_Chi_Minh`) | Suy ra |
| 11 | Thư mục nội dung không tồn tại | `NOIDI_CONTENT_DIR` (mặc định `content/lessons`, tương đối với `process.cwd()` = gốc repo) không tồn tại → trạng thái "Chỉ có khi chạy local"; tồn tại nhưng trống → trạng thái rỗng. Bản deploy không được kèm thư mục này (kiểm trong build trace) | Suy ra từ AC |
| 12 | Server action dưới `/admin` | Story này không thêm server action mới (chỉ dùng lại `signOut`). Ghi quy ước: server action admin sau này phải gọi `requireAdmin` đầu hàm | Suy ra |

## 4. Phạm vi

**Trong phạm vi:**

- Layout `/admin`: menu trái (desktop ≥ 1024 px cố định; dưới đó ngăn kéo mở bằng nút ☰), tiêu đề trang, breadcrumb, vùng nội dung, `noindex`.
- Khai báo mục menu ở một file (`label`, `href`, icon, cách khớp đường dẫn mục đang mở); story này có **Tổng quan** và **Bài học**.
- Chân menu: email admin, "Xem trang người học" (`/library`), "Đăng xuất".
- `/admin` → `/admin/dashboard`.
- Dashboard: 3 ô số bài theo trạng thái DB (Nháp · Đã xuất bản · Đã gỡ), danh sách "Đang sản xuất", 2 link PostHog/Sentry; trạng thái rỗng, lỗi DB, "Chỉ có khi chạy local".
- `/admin/lessons`: bảng slug, tiêu đề, CEFR, giọng, trạng thái kịch bản, cập nhật lần cuối; mỗi dòng dẫn tới trang bài.
- `/admin/lessons/[slug]`: brief (chủ đề, tình huống, CEFR, người nói + giọng, trọng tâm) và kịch bản (lời thoại theo người nói, từ vựng mục tiêu, ý chính, trọng tâm phát âm, người/lúc duyệt); chỉ xem.
- Migration policy đọc cho admin + pgTAP; cập nhật `database.types.ts` nếu đổi.
- Module đọc thư mục nội dung ở server (`server-only`), kiểm slug, tính trạng thái kịch bản như pipeline.
- Unit test, test Python đối chiếu hash, e2e Playwright cho luồng admin và người học; sửa e2e E00-US02.
- Cập nhật `.env.example`, `docs/context/architecture.md`, `docs/context/design-system.md` (component mới nếu có).

**Ngoài phạm vi:**

- Sửa brief, sinh kịch bản, nút chạy pipeline, tạo bài mới (E01-US09).
- Danh sách bài trên DB, duyệt/xuất bản/gỡ (E01-US05).
- Các mục menu khác (Cài đặt AI, Lỗi phát âm…), ô số liệu ngoài 3 ô trạng thái.
- Nhúng số liệu PostHog/Sentry vào dashboard (chỉ có link).
- Ghi bất kỳ dữ liệu nào (DB hay file).

**Anti-goal:** Khung chỉ đẹp cho 2 trang này — story sau muốn thêm một mục menu phải sửa layout, nhiều file, hoặc tự viết lại kiểm quyền/breadcrumb.

## 5. Giải pháp

Route `src/app/admin/` dùng một `layout.tsx` chung: cột menu trái (server component render danh sách mục từ file khai báo, phần đánh dấu mục đang mở là client component nhỏ dùng `usePathname`) và vùng nội dung. Trang con tự khai báo tiêu đề + breadcrumb qua một component khung trang dùng chung (`AdminPage` nhận `title`, `breadcrumb`, `children`), nên thêm trang mới = thêm một mục vào file menu + một `page.tsx` dùng khung đó. Dưới 1024 px, cùng danh sách menu được đặt trong `<dialog>` mở bằng nút ☰ ở thanh trên.

Dữ liệu đi qua lớp DAL ở server: `getLessonStatusCounts()` gọi `requireAdmin` rồi đếm bằng client Supabase của phiên (policy RLS mới cho admin đọc mọi trạng thái); `listProductionLessons()` / `getProductionLesson(slug)` gọi `requireAdmin` rồi đọc `NOIDI_CONTENT_DIR` bằng `node:fs`, parse YAML bằng `yaml`, JSON bằng `JSON.parse`, tính trạng thái kịch bản bằng sha256 chuẩn hóa giống `approval.py`. Mỗi hàm trả kết quả có dạng phân biệt (`ok` / `unavailable` / `error`) để trang hiện đúng trạng thái rỗng, lỗi, "Chỉ có khi chạy local" mà không ném lỗi. Phần động bọc trong `Suspense` theo yêu cầu của Cache Components.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Kiểm quyền một lần ở `admin/layout.tsx` | Layout không render lại khi điều hướng và không chặn trang con render (docs Next 16.4) |
| Client service role (`SUPABASE_SECRET_KEY`) để đếm bài | Bạn chọn policy RLS; quên kiểm quyền sẽ lộ toàn bộ DB |
| Thư viện drawer/dialog (Radix, Headless UI) | Cooking không được thêm thư viện ngoài `yaml`; `<dialog>` gốc đủ cho Esc + focus |
| Route group `(admin)` riêng | Không cần: `/admin` đã là segment thật, layout riêng là đủ |
| Hiện brief dạng văn bản thô | Bạn chọn parse bằng `yaml`; E01-US09 cũng cần |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** migration mới `supabase/migrations/<timestamp>_admin_read_lessons.sql`: policy `select` cho `authenticated` trên `lesson` và `lesson_content` với `using ((select public.is_admin()))`. Không thêm bảng/cột. Test pgTAP mới: admin đọc được bài `draft`/`archived`; người dùng thường và `anon` chỉ thấy `published`; người thường không ghi được.
- **API / server:** không có route handler mới. DAL ở `src/features/admin/` (hoặc `src/lib/admin/`, chốt ở cooking): đếm trạng thái, đọc thư mục nội dung, tính trạng thái kịch bản. Slug hợp lệ: `^[a-z0-9]+(-[a-z0-9]+)*$` và đường dẫn sau khi resolve phải nằm trong thư mục nội dung; sai → `notFound()`.
- **UI:**
  - Layout: menu trái rộng cố định (≥ 1024 px), logo, 2 mục, chân menu email + "Xem trang người học" + "Đăng xuất"; thanh trên dưới 1024 px có nút ☰ (nhãn "Mở menu") + logo.
  - Dashboard: tiêu đề "Tổng quan"; hàng 3 ô số (Nháp · Đã xuất bản · Đã gỡ, có nhãn chữ, không chỉ màu); khối "Đang sản xuất" (slug/tiêu đề + bước hiện tại, link tới trang bài); khối "Theo dõi" với 2 link mở tab mới.
  - Bài học: bảng (desktop) / danh sách thẻ (375 px) 6 cột như story; trạng thái kịch bản là nhãn chữ + icon.
  - Chi tiết bài: breadcrumb "Quản trị › Bài học › <tiêu đề>"; khối Brief; khối Kịch bản (lời thoại có tên người nói, chữ tiếng Anh `lang="en"`), Từ vựng, Ý chính, Trọng tâm; dòng trạng thái duyệt.
  - Trạng thái: đang tải (khung xám `animate-pulse`, tôn trọng reduced motion), rỗng ("Chưa có bài nào…"), lỗi DB ("Không kết nối được cơ sở dữ liệu…"), không có thư mục ("Chỉ có khi chạy local"), file hỏng (bài vẫn hiện trong danh sách với nhãn "Lỗi đọc file", không làm hỏng cả trang).
  - Chữ cụ thể chốt ở cooking, để trong `src/content/admin.ts`.
- **Dịch vụ ngoài, biến môi trường:** không gọi dịch vụ ngoài. Biến mới (tùy chọn, server): `NOIDI_ADMIN_POSTHOG_URL`, `NOIDI_ADMIN_SENTRY_URL` — bạn tự điền link dashboard thật vào `.env.local` khi muốn. Dùng lại `NOIDI_CONTENT_DIR`. Gói mới: `yaml`.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| `/admin` → `/admin/dashboard`; mọi trang dùng chung layout (menu, tiêu đề, breadcrumb, nội dung) | `admin/page.tsx` redirect; `admin/layout.tsx` + component khung trang | e2e: admin vào `/admin` → URL `/admin/dashboard`, thấy menu + tiêu đề + breadcrumb trên cả 3 trang |
| Menu chỉ mục có trang thật; mục đang mở được đánh dấu; khai báo một chỗ | File menu duy nhất; `aria-current="page"` + kiểu nổi bật; khớp tiền tố cho `/admin/lessons/[slug]` | unit: hàm khớp mục đang mở; unit: mọi `href` trong file menu có `page.tsx` tương ứng; e2e: `aria-current` đúng trên dashboard và trang bài |
| ≥ 1024 px menu cố định; < 1024 px ngăn kéo, Esc/bấm ngoài đóng, focus đúng | Cột `lg:` cố định; `<dialog>` + nút ☰ | e2e ở 375 px: mở ☰, focus vào ngăn kéo, Esc đóng và focus về ☰; mở lại, bấm nền đóng; ở 1280 px menu hiện, không có ☰. ui-verifier 375/768/1280 |
| "Đang sản xuất" đọc `NOIDI_CONTENT_DIR` ở server; không có thư mục → "Chỉ có khi chạy local" | DAL `server-only` + kết quả `unavailable` | unit: thư mục tạm có bài / trống / không tồn tại / file hỏng; e2e chạy với thư mục thật (3 bài); kiểm build trace không chứa `content/lessons` |
| Mọi trang, server action dưới `/admin` kiểm admin ở server; `noindex` | `requireAdmin` trong từng trang và từng hàm DAL; `metadata.robots` ở layout | e2e: người học vào `/admin/dashboard`, `/admin/lessons`, `/admin/lessons/standup-update-a2` → `/library?notice=no-admin`; chưa đăng nhập → `/login?next=…`; e2e đọc `<meta name="robots" content="noindex, nofollow">` |
| Trạng thái rỗng và lỗi DB có chữ tiếng Việt rõ | Kết quả phân biệt `ok/empty/error` → component trạng thái | unit cho hàm ánh xạ kết quả; kiểm tay: dừng Supabase (`npm run db:stop`… hoặc đổi URL) → dashboard hiện lỗi DB, không trắng trang |
| Token `globals.css`, chữ tiếng Việt, vùng bấm ≥ 44 px | `min-h-11` cho mục menu, nút ☰ `size-11`; chuỗi ở `src/content/admin.ts` | lint/grep không hex/px rời; ui-verifier đo vùng bấm |
| (Kỳ vọng) 3 bài hiện với trạng thái kịch bản; mở bài đọc được brief + kịch bản | DAL + trang chi tiết | e2e: `/admin/lessons` có 3 slug; mở `standup-update-a2` thấy "Linh" và "Good morning everyone." |
| (Quyết định 4) trạng thái kịch bản khớp pipeline | Hash chuẩn hóa TS | unit TS và pytest cùng đọc một fixture, khẳng định cùng một sha256 hằng; unit: sửa 1 chữ → "Đã sửa sau duyệt" |
| (Quyết định 2) policy đọc cho admin | Migration | pgTAP: admin thấy draft/archived; thường/anon không; không ghi được |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi API bằng khóa publishable + phiên người học: `select * from lesson where status = 'draft'` | Chỉ trả bài `published`; admin mới thấy draft/archived; không ai ghi được qua policy mới | pgTAP với vai trò người thường và `anon` |
| Slug độc hại: `/admin/lessons/..%2F..%2F.env.local`, `%2e%2e`, slug có `\` trên Windows, symlink trong thư mục nội dung | `notFound()`, không đọc file ngoài thư mục nội dung | unit cho hàm kiểm slug + resolve; e2e một URL `..` trả 404 |
| Người học điều hướng client-side trong `/admin` sau khi bị thu quyền (layout không render lại) | Trang con vẫn tự kiểm `requireAdmin` → bị đẩy ra | Đọc code: mỗi `page.tsx` và hàm DAL gọi `requireAdmin`; e2e E00-US02 "thu quyền" vẫn xanh |
| Thiếu biến môi trường: không có `NOIDI_CONTENT_DIR` → dùng mặc định; không có URL PostHog/Sentry → không link; URL không phải `https:` (vd `javascript:`) | Không lỗi, không link chết, không render URL lạ | unit cho hàm đọc URL (rỗng, `javascript:`, `http:`, `https:` hợp lệ) |
| Bản deploy kèm nhầm `content/lessons` hoặc module `node:fs` lọt vào bundle client | Build trace không chứa `content/lessons`; DAL import `server-only` | Kiểm `.next` sau `npm run build` (grep trace); lint `server-only` |
| Một file `script.json`/`brief.yaml` hỏng hoặc thiếu trường | Bài đó hiện "Lỗi đọc file", các bài khác vẫn hiện | unit với thư mục tạm |
| Ngăn kéo mở rồi bấm một mục menu | Ngăn kéo đóng, focus vào nội dung trang mới, cuộn trang không bị khóa | e2e ở 375 px |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Hash TS lệch Python (escape ký tự, thứ tự khóa, số) | Fixture chung có tiếng Việt, ký tự đặc biệt, số nguyên; cùng hằng sha256 trong vitest và pytest |
| Next 16.4 + Cache Components: đọc `fs`/`cookies` ngoài `Suspense` gây lỗi build | Đọc docs cục bộ khi cooking; mọi phần động sau `connection()`/`requireAdmin` và trong `Suspense`; `npm run build` là bước kiểm |
| Vercel trace kèm `content/lessons` khiến bản deploy hiện bài local | Kiểm trace sau build; nếu có thì `outputFileTracingExcludes` trong `next.config.ts` |
| `<dialog>` modal khóa cuộn/hành vi khác giữa Safari iOS và Chrome | e2e Chromium + ui-verifier; kiểm tay Safari khi có thể; `overscroll` qua CSS |
| PR #11 (đánh dấu E00-US02 done) chưa merge nên `story.mjs` vẫn báo phụ thuộc chưa xong | Bạn merge PR #11 trước khi merge PR này; code phụ thuộc đã ở `main` |

## 10. Chia bước lớn

1. Migration policy admin đọc `lesson`/`lesson_content` + pgTAP; `db:reset`, `db:types`.
2. Cài `yaml`; module DAL nội dung (kiểm slug, đọc thư mục, hash trạng thái) + đếm trạng thái DB + đọc URL theo dõi; unit test + fixture hash chung + pytest đối chiếu.
3. File khai báo menu, chuỗi `src/content/admin.ts`, layout admin (menu trái, ngăn kéo `<dialog>`, chân menu), component khung trang (tiêu đề + breadcrumb) và các trạng thái.
4. Trang `/admin` (redirect), `/admin/dashboard`, `/admin/lessons`, `/admin/lessons/[slug]`; dọn chuỗi tạm trong `auth.ts`.
5. E2E admin/người học/ngăn kéo; sửa e2e E00-US02; `.env.example`, `architecture.md`, `design-system.md`; build + kiểm trace.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (chữ chi tiết chốt ở cooking)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — không cần khóa mới; 2 URL tùy chọn bạn tự điền
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (7 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
