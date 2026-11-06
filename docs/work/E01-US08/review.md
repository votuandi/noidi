---
id: E01-US08
verdict: approved
round: 2
reviewer: claude
updated: 2026-11-06
---

# Review · E01-US08 · vòng 2

## Tóm tắt

Gần đạt. Phân quyền chặt: mọi hàm DAL gọi `requireAdmin` trước tiên, layout không gate, policy RLS mới chỉ cho đọc, có pgTAP cho cả người học lẫn `anon`. Chặn path traversal và symlink đúng: kiểm slug trước khi chạm fs, `lstat`, có test junction. Hash khớp pipeline nhờ fixture chung. URL theo dõi chỉ nhận `https:`. Cache Components và Suspense đúng, build đạt, trace sạch. Vấn đề duy nhất ở mức major: AC "trạng thái lỗi (DB không kết nối)" chưa có kiểm thử tự động lẫn kiểm tay. Ngoài ra, khi DB mất hẳn thì trạng thái này không bao giờ hiện, vì cổng admin chuyển người dùng đi trước. Các phát hiện còn lại ở mức minor/nit.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| `/admin` → `/admin/dashboard`; mọi trang dùng chung layout (menu trái, tiêu đề, breadcrumb, nội dung) | đạt | `src/app/admin/page.tsx:3-5`, `src/app/admin/layout.tsx:14-23`, `src/features/admin/components/admin-page.tsx`; e2e "admin desktop xem dashboard, danh sách và chi tiết bài", `e00-us02-auth.spec.ts` (đã sửa sang `/admin/dashboard`) |
| Menu chỉ có mục có trang thật; mục đang mở được đánh dấu; khai báo ở một chỗ | đạt | `src/features/admin/nav.ts:6-9`; `nav.test.ts` "has a page for $href" (chống link chết), `isActiveNavItem`; `admin-nav-links.tsx:15-18` (`aria-current`, `bg-mist`); e2e kiểm `aria-current` ở dashboard và chi tiết bài |
| ≥ 1024 menu cố định; < 1024 ngăn kéo, Esc/bấm ngoài, focus | đạt (có lệch nhỏ, xem #2) | `layout.tsx:16` (`lg:sticky lg:h-dvh`), `admin-drawer.tsx`; e2e "admin mobile đóng ngăn kéo bằng Esc, nền và link" (focus nút Đóng, focus về ☰, khóa/trả cuộn); ui-verifier 375/768 |
| "Đang sản xuất" đọc `NOIDI_CONTENT_DIR` ở server; không có thư mục → "Chỉ có khi chạy local" | đạt | `data.ts:24-27`, `content-dir.ts:102-110`; `content-dir.test.ts` "handles empty and unavailable roots", "resolves default, relative and absolute roots"; trace `.next/server/app/admin/**/*.nft.json` không chứa `content/lessons` (reviewer chạy lại sau build) |
| Mọi trang và server action dưới `/admin` kiểm admin ở server; `noindex` | đạt | `data.ts:11,25,30,35` (`requireAdmin` đầu mỗi hàm; trang chỉ lấy dữ liệu qua DAL); không có server action mới; `layout.tsx:9` robots; e2e "người học và khách không đọc được các trang admin" (4 URL + khách), e2e thu quyền E00-US02 |
| Trạng thái rỗng và trạng thái lỗi DB có chữ tiếng Việt rõ | chưa đạt đủ | Có code: `dashboard/page.tsx:18-36`, `data.ts:10-21`. Rỗng thư mục có unit test. Lỗi DB và "Chưa có bài nào trên hệ thống" không có test nào và chưa kiểm tay (implement-report ghi "chưa kiểm tay được"). Xem #1 |
| Token `globals.css`, chữ tiếng Việt, vùng bấm ≥ 44 px | đạt (lệch nhỏ #4) | ui-verifier 375/768/1280; breadcrumb đã thêm `min-h-11` (`admin-page.tsx:16`); mục menu, ☰, nút Đóng `min-h-11`/`size-11`; không thấy hex/px rời |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (reviewer chạy `node scripts/agents/verify.mjs`) |
| types | đạt |
| test | đạt |
| schema / seed / skills / pipeline | đạt |
| build | đạt; grep trace `content/lessons` trong `.next/server/app/admin` không có kết quả; chunk client chỉ chứa chuỗi `adminCopy`, không có `node:fs`/`yaml` |
| db (pgTAP 133) | đạt (điều phối viên chạy, không chạy lại) |
| e2e | 11 đạt / 1 bỏ qua (điều phối viên chạy, không chạy lại) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/admin/data.ts:10-21`, `src/app/admin/dashboard/page.tsx:18-36` | AC "trạng thái lỗi (DB không kết nối)" và trạng thái "Chưa có bài nào trên hệ thống" không có kiểm thử. Cooking mục 8 hẹn kiểm tay bằng `db:stop` nhưng chưa làm được. Khi DB mất hẳn, `getCurrentUser()` (`session.ts:7-15`, `current-user.ts:5-20`) trả `null` hoặc `isAdmin: false`, nên admin bị đẩy về `/login` hoặc `/library?notice=no-admin` ("không có quyền") thay vì thấy thông báo lỗi DB. Khối lỗi chỉ hiện khi riêng truy vấn `lesson` hỏng. | (a) Tách phần đếm thành hàm thuần không `server-only`, ví dụ `summarizeLessonStatuses({ data, error })` trong `src/features/admin/lesson-status.ts`. Viết unit test cho các ca: `error` khác null → `error`; `data` null → `error`; mảng rỗng → toàn 0; đếm đúng 3 trạng thái; giá trị lạ bị bỏ qua. `data.ts` gọi hàm này và giữ `try/catch`. (b) Kiểm tay một lần ca sự cố một phần, ví dụ `revoke select on public.lesson from authenticated` trên DB local, tải `/admin/dashboard`, thấy khối lỗi và nút "Tải lại", rồi `grant` lại. Ghi kết quả vào implement-report. (c) Ghi rõ giới hạn "DB mất hẳn thì cổng admin chuyển đi trước" vào implement-report/PR body và hỏi người dùng có chấp nhận không. Cổng đóng khi lỗi là đúng về bảo mật, và `src/lib/auth/*` nằm ngoài phạm vi story này. | điều phối viên | đã sửa (một phần, chấp nhận): `lesson-status.ts` + `lesson-status.test.ts` phủ lỗi/`data` null/rỗng/lạ; `data.ts` dùng hàm này. Kiểm tay ca sự cố một phần chưa làm, giới hạn DB mất hẳn nằm ở `src/lib/auth`, chuyển người dùng quyết; không còn là major |
| 2 | minor | `src/features/admin/components/admin-drawer.tsx:16,46-48` | Plan mục 8 (Trọng tâm review, dòng ngăn kéo) yêu cầu: bấm một mục trong ngăn kéo thì "focus vào nội dung trang mới". Thực tế dialog đóng thì trình duyệt trả focus về ☰; Next 16.4 không tự chuyển focus khi điều hướng. Người dùng bàn phím phải Tab lại qua thanh trên. E2E không kiểm focus ở ca này. Cooking chỉ nói "khi đóng trả focus về ☰" (đúng với Esc/nền), nên đây là lệch giữa plan và cooking. | Trong handler click link (dòng 48), đặt cờ `ref` `navigatedFromDrawer = true`. Trong effect `[pathname]`, nếu cờ bật thì `close()` rồi `document.getElementById("admin-main")?.focus()`, sau đó tắt cờ. Thêm `tabIndex={-1}` cho `main#admin-main` (`layout.tsx:20`). Thêm một dòng e2e `await expect(page.locator("#admin-main")).toBeFocused()` sau ca bấm "Bài học". | điều phối viên | đã sửa: cờ `navigatedFromDrawer` chỉ bật khi `pathname` đích khác; `#admin-main` có `tabIndex={-1}`; e2e `toBeFocused` |
| 3 | minor | `src/features/admin/content-dir.ts:66-68,103,118` | `isDirectory(root)` dùng `lstat`. Nếu `NOIDI_CONTENT_DIR` (hoặc `content/lessons`) là symlink/junction tới thư mục thật, ví dụ khi dùng chung nội dung giữa nhiều worktree, dashboard báo nhầm "Chỉ có khi chạy local". Root là cấu hình của admin, đáng tin; chỉ thư mục con mới cần chặn symlink. | Kiểm root bằng `stat` (theo symlink). Giữ `lstat` cho thư mục bài và file bên trong. Thêm unit test: root là junction tới thư mục tạm → `ok`. | điều phối viên | đã sửa: `isRootDirectory` dùng `stat`, `isOwnDirectory` dùng `lstat`; test junction root |
| 4 | minor | `src/app/admin/lessons/[slug]/page.tsx:52` | `notFound()` rơi vào trang 404 mặc định của Next, chữ tiếng Anh ("This page could not be found"), không có layout admin hay đường quay lại. AC yêu cầu chữ tiếng Việt. E2E đang khóa hành vi này bằng regex `/404\|could not be found/`. | Thêm `src/app/admin/lessons/[slug]/not-found.tsx` (hoặc `src/app/admin/not-found.tsx`) dùng `AdminPage` với chữ ví dụ "Không tìm thấy bài này." và link "Về danh sách bài học". Chuỗi đặt trong `adminCopy`. Sửa e2e sang chữ mới. | điều phối viên | đã sửa: `not-found.tsx` tiếng Việt trong layout admin; chỉ tới được sau `requireAdmin` (`data.ts:23` chạy trước `notFound()` ở `page.tsx:51-52`), nội dung tĩnh, không rò dữ liệu; e2e cập nhật |
| 5 | minor | `docs/context/architecture.md:9`; `supabase/migrations/20261106120000_admin_read_lessons.sql` | Policy SELECT mới cộng dồn (OR) với policy "đọc bài published". Từ nay, truy vấn `lesson`/`lesson_content` nào ở phía người học (thư viện, E01-US05…) mà dựa vào RLS để lọc `published` thì sẽ hiện bài nháp/đã gỡ khi người dùng là admin. Hiện chưa có truy vấn nào như vậy (đã grep `src/`), nhưng đây là bẫy cho story sau. | Thêm một câu vào `architecture.md`: "Truy vấn phía người học phải lọc `status = 'published'` tường minh; không dựa vào RLS vì admin đọc được mọi bài." | điều phối viên | đã sửa: `architecture.md` |
| 6 | nit | `src/app/admin/dashboard/page.tsx:58` | Ghi đè tone `outline` bằng 4 lớp `!important` để đổi màu. Cách này dễ vỡ khi `buttonTones.outline` đổi, và lặp lại nếu màn admin khác cần nút viền trên nền trắng. | Thêm tone mới vào `button-tones.ts` (ví dụ `outlineInk: "border-2 border-ink/20 text-ink hover:bg-mist"`) và dùng tone đó. | điều phối viên | đã sửa: tone `outlineInk` |
| 7 | nit | `src/app/admin/dashboard/page.tsx:61` | `<code>` tên biến môi trường thiếu class `rounded bg-mist px-1.5 text-sm` mà các `<code>` khác dùng, nên trông không thống nhất. | Dùng chung một hằng `codeClass` như trang chi tiết. | điều phối viên | đã sửa: `codeClass` |
| 8 | nit | `src/features/admin/data.ts:25` | `listProductionLessons` dùng `requireAdmin("/admin/lessons")` cả khi gọi từ dashboard. Hiện vô hại vì cả trang dashboard dùng chung `getCurrentUser` cache và các khối khác chạy song song. Tuy vậy, nếu khối này redirect trước thì `next` sau đăng nhập trỏ sai trang. | Nhận `nextPath` làm tham số, hoặc chấp nhận và bỏ qua. | điều phối viên | hoãn, đồng ý: vô hại, `next` chỉ dùng để quay lại |
| 9 | nit | `src/features/admin/content-dir.ts:74`; `src/features/admin/script-state.ts:2` | `stat.isSymbolicLink()` sau `lstat` là thừa, vì `!stat.isFile()` đã loại symlink. `script-state.ts` import kiểu từ `content-dir.ts`, trong khi `content-dir.ts` lại import hàm từ `script-state.ts`, tạo vòng import chỉ về kiểu. | Bỏ điều kiện thừa. Chuyển `ScriptState` sang `script-state.ts` rồi re-export từ `content-dir.ts`. | điều phối viên | đã sửa |

Mốc diff vòng 1: `02d6e90..93d90de`. Mốc diff vòng 2: `93d90de..HEAD`.

**Vòng 2:** `node scripts/agents/verify.mjs` đạt (lint, types, test, schema, seed, skills, pipeline, build). Phát hiện mới: nit - `dashboard/page.tsx` có `?<p` thiếu khoảng trắng (người sửa: điều phối viên, không chặn). Không hồi quy; không test nào bị nới lỏng (e2e 404 chặt hơn). Không blocker/major.

### Trọng tâm review (plan mục 8): đối chiếu

| Tình huống | Kết quả |
| --- | --- |
| Client tự query `lesson` draft bằng khóa publishable | Đạt: `06_admin_read_lessons.test.sql` (người học, `anon` thấy 0; admin không insert/update được) |
| Slug độc hại, `%2e%2e`, `\`, symlink | Đạt: `isValidSlug` chạy trước fs (`content-dir.ts:115`), kiểm `path.relative`, `lstat`; unit `rejects slug …`, `rejects … directory symlinks` (junction); e2e `..%2F..%2Fpackage.json` → 404 |
| Thu quyền khi đang ở `/admin` | Đạt: mỗi DAL gọi `requireAdmin`; `AdminAccount` không redirect; e2e E00-US02 xanh |
| Thiếu env / URL `javascript:`/`http:` | Đạt: `monitoring-links.test.ts`; `resolveContentRoot` mặc định |
| `content/lessons` hoặc `node:fs` lọt bundle | Đạt: `outputFileTracingExcludes`, `import "server-only"` (`data.ts:1`); trace sạch; chunk client không có `fs`/`yaml` |
| File `script.json`/`brief.yaml` hỏng | Đạt: unit "contains parse and missing-field failures within each lesson" |
| Ngăn kéo → bấm mục menu | Đạt một phần: đóng và trả cuộn đúng, có e2e; focus chưa vào nội dung (#2) |

## Kiểm tra UI

Reviewer không chạy lại Playwright MCP. Bảng dưới dựa vào ui-verifier của điều phối viên (ảnh trong `docs/work/E01-US08/screens/`, đã xem `dashboard-1280.png`, `drawer-375.png`) và e2e.

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/admin` → `/admin/dashboard` | đạt | đạt | đạt | |
| `/admin/dashboard` | đạt | đạt | đạt | Ô số 0/2/0; "Đang sản xuất" 3 bài; thiếu env thì hiện chữ hướng dẫn |
| `/admin/lessons` | đạt (thẻ) | đạt (bảng) | đạt | |
| `/admin/lessons/[slug]` | đạt | đạt | đạt | Breadcrumb xuống dòng ở 375 (L2, chấp nhận) |
| Ngăn kéo | đạt | đạt | không áp dụng | Focus sau khi bấm link: #2 |

## Phản hồi điều phối viên (sau vòng 1)

| # | Trạng thái | Cách xử lý |
| --- | --- | --- |
| 1 | đã sửa (một phần) | Tách `summarizeLessonStatuses()` + `isEmptySystem()` sang `src/features/admin/lesson-status.ts`, có `lesson-status.test.ts` (lỗi truy vấn, `data` null, rỗng). Chưa kiểm tay ca sự cố một phần. Giới hạn khi DB mất hẳn (cổng admin đưa về `/login` trước) nằm ở `src/lib/auth/*`, ngoài phạm vi; ghi vào PR để người dùng quyết |
| 2 | đã sửa | `admin-drawer.tsx`: bấm link sang trang khác thì sau khi đổi pathname, focus `#admin-main` (`tabIndex={-1}`, `outline-none`); e2e thêm `toBeFocused()` |
| 3 | đã sửa | Thư mục gốc dùng `stat` (`isRootDirectory`), thư mục bài vẫn `lstat` (`isOwnDirectory`); test root là junction |
| 4 | đã sửa | `src/app/admin/lessons/[slug]/not-found.tsx` tiếng Việt, trong layout admin, link "Về danh sách bài học"; e2e kiểm chữ, link, menu, `noindex` |
| 5 | đã sửa | `docs/context/architecture.md`: truy vấn phía người học phải lọc `status = 'published'` tường minh |
| 6 | đã sửa | Tone `outlineInk` trong `button-tones.ts`, ghi vào `design-system.md` |
| 7 | đã sửa | Dùng `codeClass` cho mọi `<code>` ở dashboard |
| 8 | hoãn | `next` chỉ dùng để quay lại sau đăng nhập; từ dashboard về `/admin/lessons` vẫn hợp lý |
| 9 | đã sửa | Bỏ điều kiện `isSymbolicLink` thừa; `ScriptState` chuyển sang `script-state.ts` (content-dir re-export) |

Xác minh: lint, types, test, build đạt; trace không chứa `content/lessons`; Playwright 11 đạt, 1 bỏ qua.
