---
id: E02-US02
status: approved
updated: 2026-11-07
---

# Plan · E02-US02 · Thư viện bài và bộ lọc

## 1. Hiểu story

Người học đăng nhập vào `/library` thấy danh sách bài **đã xuất bản** (dữ liệu admin quản lý ở E01-US05), lọc theo chủ đề, CEFR, giọng, thời lượng (kết hợp được) và bộ lọc được nhớ cho lần sau. Mỗi thẻ bài cho biết tiêu đề, tình huống, CEFR, giọng, thời lượng, tốc độ nói và trạng thái học của chính mình. Bấm thẻ → `/lesson/[slug]`: giới thiệu, nghe thử 10 giây đầu, nút **Bắt đầu** hiện "Sắp có" (trình phát ở E03-US04). Sau story này vòng admin → người học chạy trọn: gỡ bài ở admin thì bài biến mất khỏi Thư viện, xuất bản lại thì quay lại.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/app/(app)/library/page.tsx` | Trang tạm + `LibraryNotice` (thông báo `?notice=no-admin`) | Thay nội dung, giữ `LibraryNotice` |
| `src/app/(app)/layout.tsx` | Header + `AccountMenu`, `<main className="shell">` | Dùng lại cho `/lesson/[slug]` (cùng route group) |
| `src/proxy.ts` | matcher `/login`, `/library`, `/settings`, `/admin` | Thêm `/lesson/:path*` |
| `src/lib/auth/session.ts` | `requireUser(next)`, `getCurrentUser()` | Bảo vệ trang, lấy `user.id` |
| `src/lib/supabase/server.ts` | Client server theo phiên | DAL thư viện dùng client này (RLS) |
| `supabase/migrations/20261103120000_core_schema.sql` | `lesson` (không có `situation`), `lesson_progress`, `test_attempt`, index `lesson_library_idx` | Thêm cột `situation`; đọc tiến độ, điểm |
| `supabase/migrations/20261103120100_rls_and_storage.sql` | Policy đọc `lesson` published; bucket `lessons` công khai; bảng người dùng chỉ chủ nhân | Admin thấy cả draft qua `is_admin()` → **phải lọc `status = 'published'` tường minh** |
| `packages/lesson-schema/lesson.schema.json` | Gói bài, `additionalProperties: false`, chưa có `situation` | Thêm trường tùy chọn `situation` |
| `supabase/seed/lessons/*/v1/lesson.json`, `supabase/scripts/seed-sql.mjs`, `supabase/seed.sql` | 2 bài seed published (`meetings`, `calls`; B1; en-US; 17 s, 28 s) | Thêm `situation`, sinh lại seed |
| `src/app/admin/lessons/system/[slug]/page.tsx` | Trang bài admin, có `publishedNote` khi published | Thêm liên kết "Xem trong Thư viện" |
| `src/content/auth.ts` | Chữ của app (`library`, `libraryTitle`…) | Chữ thư viện mới đặt ở `src/content/library.ts` |
| `tests/e2e/e01-us05-review-publish.spec.ts`, `tests/e2e/helpers` | e2e publish/archive với Supabase local | Mẫu cho e2e admin gỡ → thư viện mất bài |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | "Tình huống" trên thẻ lấy từ đâu (DB/gói bài chưa có)? | Thêm trường `situation` tiếng Việt, tùy chọn, 1–160 ký tự vào `lesson` (migration) và schema gói bài; seed điền cho 2 bài; thẻ ẩn dòng khi trống. Pipeline sinh trường này để E01-US04 | Bạn |
| 2 | Bộ lọc nhớ ở đâu? | Trên URL query (chia sẻ được, Back đúng) + `localStorage`; vào `/library` không tham số thì khôi phục từ `localStorage` | Bạn |
| 3 | Điểm trên thẻ? | Điểm cao nhất `test_attempt.score` của bài, làm tròn số nguyên, chỉ hiện khi có | Bạn |
| 4 | Trạng thái học | Không có dòng `lesson_progress` → "Chưa học"; có dòng, `completed_at` null → "Đang học"; `completed_at` có → "Đã xong" (+ "· N điểm" nếu có) | Suy ra từ schema |
| 5 | Kết hợp bộ lọc | 4 nhóm (chủ đề, CEFR, giọng, thời lượng), mỗi nhóm chọn một giá trị hoặc "Tất cả"; giữa các nhóm là AND | Suy ra từ AC |
| 6 | Nhóm thời lượng | "Dưới 1 phút" (< 60 s), "1–2 phút" (60–120 s), "Trên 2 phút" (> 120 s) — khớp khung A2/B1/B2 ở `02-content-plan.md` | Suy ra |
| 7 | Giá trị lựa chọn của bộ lọc | Lấy từ các bài đã xuất bản (không hiện lựa chọn rỗng); CEFR luôn đủ A2/B1/B2. Nhãn tiếng Việt từ bảng trong `src/content/library.ts` (giọng: en-US Mỹ, en-GB Anh, en-IN Ấn Độ, en-SG Singapore, en-AU Úc; chủ đề: meetings Họp, calls Gọi điện, presentations Thuyết trình, small-talk Small talk, news Tin tức); slug lạ → hiện nguyên slug | Suy ra |
| 8 | Lọc ở server hay client? | Server tải **mọi** bài published (chỉ cột metadata, ≤ 100 dòng) + trạng thái của người học; component client lọc tại chỗ → đổi lọc tức thì, không round-trip | Suy ra từ AC hiệu năng |
| 9 | Nghe thử 10 giây | `<audio preload="none">` URL public bucket `lessons` (`lesson.media.audio`); nút Nghe thử/Dừng, tự dừng ở 10 s hoặc hết bài, hiện thanh tiến độ 0–10 s | Suy ra |
| 10 | Bài không published / slug sai ở `/lesson/[slug]` | `notFound()` cho mọi vai trò (kể cả admin) | Suy ra từ `architecture.md` |
| 11 | "Xem trong Thư viện" trong admin trỏ đâu? | `/lesson/<slug>`, chỉ hiện khi bài `published` | Suy ra |
| 12 | Sắp xếp danh sách | CEFR tăng dần, rồi tiêu đề (locale `vi`) | Suy ra |

## 4. Phạm vi

**Trong phạm vi:**

- Migration cột `lesson.situation`; schema gói bài thêm `situation`; sinh lại kiểu TS, kiểu DB, seed.
- DAL `src/features/library/` (server-only): danh sách bài published, trạng thái học + điểm của người dùng hiện tại, một bài published theo slug.
- `/library`: bộ lọc 4 nhóm, thẻ bài, trạng thái rỗng, trạng thái chưa có bài, lỗi DB.
- `/lesson/[slug]`: giới thiệu, nghe thử 10 giây, nút Bắt đầu "Sắp có", 404.
- Proxy bảo vệ `/lesson/*`; liên kết "Xem trong Thư viện" ở trang bài admin.
- Unit test (lọc, ánh xạ trạng thái, đọc/ghi bộ lọc), pgTAP cho cột mới, e2e vòng admin → người học.

**Ngoài phạm vi:**

- Trình phát bài (E03-US04), tab điều hướng dưới cùng/`today`, tìm kiếm theo chữ, phân trang.
- Pipeline sinh `situation` từ brief (E01-US04); sự kiện analytics cho thư viện (catalog chưa có).
- Lưu bộ lọc theo tài khoản (DB).

**Anti-goal:** Người học lọc xong mà vẫn phải mở từng bài mới biết bài có hợp mình không (thẻ thiếu thông tin hoặc bộ lọc ra kết quả rỗng khó hiểu) — hoặc admin thấy bài nháp lẫn trong Thư viện.

## 5. Giải pháp

Trang `/library` là server component: `requireUser`, gọi DAL lấy bài published (cột `id, slug, title, situation, topic, cefr, accent, duration_ms, wpm`) và trạng thái học (`lesson_progress` + max `test_attempt.score` theo `lesson_id`, của `auth.uid()` qua RLS, thêm `.eq("user_id", user.id)` tường minh). Dữ liệu gộp thành mảng thẻ, truyền cho một client component `LibraryBrowser` nhỏ: đọc bộ lọc từ URL (`useSearchParams`), không có thì khôi phục `localStorage`, lọc bằng hàm thuần `filterLessons()`, ghi lại URL bằng `router.replace` (không cuộn) và `localStorage`.

`/lesson/[slug]` là server component lấy một bài published theo slug, hiển thị metadata và một client component `PreviewPlayer` nhỏ phát URL public của audio, dừng ở 10 s. Nút Bắt đầu là nút vô hiệu kèm nhãn "Sắp có".

Trường `situation` đi theo đường dữ liệu đã có: schema → `lesson.generated.ts` (sinh) → `lesson.json` seed → `seed-sql.mjs` → `seed.sql`; DB thêm cột nullable có check độ dài.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Lọc ở server bằng query mỗi lần đổi lọc | Mỗi lần bấm một round-trip 4G (~200–400 ms); 100 dòng metadata nhỏ (~20 KB) tải một lần rẻ hơn |
| Nhớ lọc bằng cookie / DB | Bạn chọn URL + localStorage (Q2) |
| Lấy tình huống từ `brief.yaml` | Tiếng Anh, dài; brief không lên DB |
| Đọc `lesson_content.payload` cho trang giới thiệu | Payload lớn; mọi thứ cần đã ở bảng `lesson` |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** migration `lesson.situation text null check (char_length between 1 and 160)`; schema `situation` (string 1–160, tùy chọn); cập nhật seed 2 bài. Không bảng mới, không policy mới.
- **API / server:** không route handler mới. DAL `src/features/library/data.ts` (`server-only`): `listLibrary(userId)` → `{ kind: "ok", lessons: LibraryLesson[] } | { kind: "error" }`; `getPublishedLesson(slug)` → bài hoặc `null`/lỗi. Hàm thuần trong `src/features/library/filters.ts` (parse/serialize query, `filterLessons`, nhóm thời lượng, lựa chọn có sẵn) và `status.ts` (gộp tiến độ + điểm).
- **UI:** `/library` — tiêu đề, hàng bộ lọc (4 nhóm chip), số bài khớp, lưới thẻ (1 cột mobile, 2 cột ≥ 768 px, 3 cột ≥ 1280 px), trạng thái rỗng có nút **Xóa lọc**, trạng thái "Chưa có bài nào", lỗi tải có nút Tải lại. `/lesson/[slug]` — liên kết về Thư viện, tiêu đề, tình huống, chip metadata, khối Nghe thử 10 giây, nút Bắt đầu (vô hiệu, "Sắp có"). Admin: liên kết "Xem trong Thư viện". Chi tiết px/màu ở `cooking.md`.
- **Dịch vụ ngoài, biến môi trường:** chỉ Supabase (đã có `NEXT_PUBLIC_SUPABASE_URL` để dựng URL public). Không biến mới.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Chỉ bài `published` hiện | DAL `.eq("status", "published")` tường minh ở cả danh sách và trang bài | e2e: admin gỡ bài → `/library` mất bài, `/lesson/<slug>` 404; xuất bản lại → quay lại. e2e: admin đăng nhập không thấy bài draft trong thư viện |
| Lọc chủ đề, CEFR, giọng, thời lượng; kết hợp | `filterLessons()` AND giữa các nhóm | unit `filters.test.ts` (từng nhóm, kết hợp, giá trị lạ bị bỏ qua); e2e lọc "B1" |
| Bộ lọc được nhớ | URL query + `localStorage` key `noidi.library.filters.v1` | unit parse/serialize; e2e: chọn lọc → vào lại `/library` không tham số → lọc được khôi phục |
| Thẻ đủ thông tin + trạng thái | Thẻ hiện tiêu đề, tình huống, CEFR, giọng, thời lượng (m:ss), tốc độ (từ/phút), trạng thái + điểm | unit `status.test.ts` (4 trạng thái, max điểm, làm tròn); e2e đọc thẻ seed |
| Nghe thử 10 giây đầu | `PreviewPlayer` dừng ở `min(10 s, duration)` | e2e: bấm Nghe thử → `audio.paused === false`; unit hàm giới hạn thời gian; tay: nghe 10 s rồi tự dừng |
| < 1 s với 100 bài trên 4G | Một truy vấn chỉ cột metadata, không payload; lọc client; không ảnh | Script/e2e seed 100 bài tạm, đo trên `next build && next start` với Playwright giả lập 4G (≈ 9 Mbps, RTT 170 ms): thời gian tới khi thẻ đầu tiên hiện < 1000 ms; ghi số đo vào `implement-report.md` |
| Trạng thái rỗng + chưa có bài nào | Hai khối riêng; "Chưa có bài khớp bộ lọc" + nút Xóa lọc | unit render hoặc e2e: lọc tổ hợp không có bài → thấy nút → bấm → đủ bài; pgTAP/e2e với 0 bài published (gỡ cả 2) → "Chưa có bài nào" |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Tài khoản admin mở `/library` hoặc `/lesson/<slug-nháp>` (RLS admin cho đọc mọi bài) | Không thấy bài draft/archived; trang bài nháp 404 | e2e bằng tài khoản admin |
| Client tự gọi API bằng khóa công khai + phiên của mình để đọc tiến độ/điểm người khác | RLS chỉ trả dòng của chính mình; DAL vẫn lọc `user_id` | pgTAP đã có cho `lesson_progress`/`test_attempt`; review kiểm DAL không dùng service role |
| URL/localStorage chứa giá trị lạ (`?cefr=Z9`, JSON hỏng, localStorage bị chặn) | Bỏ qua giá trị lạ, không crash, không ném khi `localStorage` throw | unit parse + try/catch |
| Khôi phục lọc từ localStorage gây vòng lặp `router.replace` hoặc đè lọc trên URL chia sẻ | Chỉ khôi phục khi URL không có tham số lọc; ghi một lần | unit/e2e: mở URL có `?cefr=B2` → giữ B2 dù localStorage là B1 |
| Audio thiếu trong Storage / lỗi phát | Nút Nghe thử hiện lỗi ngắn ("Không phát được bản nghe thử"), trang không vỡ | e2e chặn request audio hoặc unit trạng thái lỗi |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| `cacheComponents` + dữ liệu theo người dùng: render tĩnh sai hoặc lỗi "dynamic data outside Suspense" | Đọc docs Next 16.4 cục bộ; phần đọc phiên/dữ liệu bọc `Suspense`, theo mẫu `LibraryNotice` |
| `useSearchParams` trong client component cần `Suspense` boundary khi build | Bọc `LibraryBrowser` trong `Suspense` có fallback khung xương |
| Thêm trường vào schema làm lệch pipeline Python / CI `db` (kiểu DB) | Trường tùy chọn; chạy `pytest`, `db:types`, `schema` trong verify |
| Đo 4G không ổn định trên máy local | Đo trên bản build, lấy trung vị 3 lần, ghi số; không đưa vào CI |

## 10. Chia bước lớn

1. Migration `situation` + pgTAP; schema + sinh kiểu; seed lesson.json + `seed.sql`; `db:types`.
2. `src/features/library/` (data, filters, status) + unit test; chữ `src/content/library.ts`.
3. `/library` (server + `LibraryBrowser` client) với mọi trạng thái.
4. `/lesson/[slug]` + `PreviewPlayer`; proxy matcher; liên kết admin.
5. e2e vòng admin → người học, lọc nhớ, đo hiệu năng 100 bài; cập nhật `architecture.md`.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (hoặc story không có UI)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (3–5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
