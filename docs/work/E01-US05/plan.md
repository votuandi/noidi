---
id: E01-US05
status: approved
updated: 2026-11-06
---

# Plan · E01-US05 · Admin: danh sách bài, duyệt và xuất bản

> Bạn yêu cầu (2026-11-06): "don't ask me anymore in this story, choose your suggestions" — mọi câu hỏi dưới đây do điều phối viên chọn phương án khuyến nghị; cổng duyệt plan/cooking được bạn ủy quyền.

## 1. Hiểu story

Admin cần một chỗ trong `/admin/lessons` để xem mọi bài **đã nằm trong DB** (nháp, đã xuất bản, đã gỡ), mở từng bài xem thông tin + transcript + lịch sử trạng thái, tick checklist kiểm duyệt 6 mục cho đúng phiên bản hiện hành, sửa nguồn/giấy phép nếu thiếu, rồi **Xuất bản** hoặc **Gỡ bài**. Mọi quyền và điều kiện xuất bản được kiểm ở server và trong DB. Sau story: admin gỡ/xuất bản lại được 2 bài seed, dashboard đổi số đếm; E02-US02 chỉ cần lọc `status = 'published'`.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/app/admin/lessons/page.tsx` | Danh sách "Đang sản xuất" (bài local) | Thêm nhóm "Trên hệ thống" + bộ lọc trạng thái |
| `src/app/admin/lessons/[slug]/*` | Trang bài local (brief, kịch bản) | Bài DB dùng route riêng `/admin/lessons/system/[slug]` |
| `src/app/admin/dashboard/page.tsx` | Đếm bài theo trạng thái (`getLessonStatusCounts`) | Phải cập nhật ngay sau khi đổi trạng thái |
| `src/features/admin/data.ts` | DAL server-only, `requireAdmin` mỗi hàm | Thêm hàm đọc danh sách/chi tiết bài DB |
| `src/app/admin/lessons/actions.ts` | Server action pipeline (requireAdmin) | Thêm action duyệt/xuất bản/gỡ (file riêng) |
| `src/content/admin.ts` | Chuỗi admin, `statuses` | Thêm chuỗi mới |
| `supabase/migrations/*` | `lesson`, `lesson_content`, RLS đọc published, admin đọc mọi bài, `is_admin()` | Migration mới: bảng checklist, lịch sử, RPC ghi, cột nguồn/giấy phép nullable, policy bài archived |
| `supabase/tests/06_admin_read_lessons.test.sql` | pgTAP quyền đọc | Thêm file test `07_lesson_review.test.sql` |
| `packages/lesson-schema` | enum `License` (owned, consent, contract, public-domain, cc-by, cc-by-sa) | Không đổi schema gói bài |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Ghi trạng thái bằng gì? | RPC Postgres `security definer` (`save_lesson_review`, `publish_lesson`, `archive_lesson`), mỗi hàm kiểm `is_admin()`, kiểm điều kiện xuất bản, đổi trạng thái + ghi lịch sử trong một giao dịch. Server action gọi `requireAdmin` rồi gọi RPC bằng phiên người dùng. Không dùng `SUPABASE_SECRET_KEY` | Điều phối viên (ủy quyền) — kiểm tra ở cả server và DB, không cần khóa bí mật trên web |
| 2 | Checklist lưu thế nào? | Bảng `lesson_review` khóa `(lesson_id, version)`, 6 cột boolean theo mục 7 Kế hoạch nội dung; phiên bản mới → chưa có dòng → checklist trống | Điều phối viên (ủy quyền) |
| 3 | "Điền nguồn, giấy phép nếu thiếu" khi cột đang NOT NULL? | Cho `lesson.source`, `lesson.license` nullable; ràng buộc CHECK: `status = 'published'` thì phải có cả hai và giấy phép thuộc nhóm thương mại. Mở rộng giá trị `license` trong DB thêm `cc-by-nc`, `cc-by-nd`, `cc-by-nc-sa`, `cc-by-nc-nd` (chỉ để ghi nhận và chặn kèm lý do); schema gói bài giữ nguyên | Điều phối viên (ủy quyền) — đúng mục 3 Kế hoạch nội dung "loại mọi NC/ND" |
| 4 | Chuyển trạng thái nào hợp lệ? | `draft → published`, `archived → published` (xuất bản lại), `published → archived`. Không archive bài nháp, không về lại draft | Suy ra từ story + kỳ vọng "gỡ rồi xuất bản lại" |
| 5 | "Người học đang học dở vẫn mở được phiên bản cũ" | Policy SELECT thêm: người dùng có dòng `lesson_progress` của bài đó đọc được `lesson` và `lesson_content` của bài `archived`. Bucket `lessons` công khai nên audio vẫn tải được | Điều phối viên (ủy quyền) |
| 6 | Route chi tiết bài DB | `/admin/lessons/system/[slug]` (đoạn tĩnh thắng `[slug]`); nhóm/lọc bằng query `?group=system&status=draft` trên `/admin/lessons` | Điều phối viên (ủy quyền) — giữ menu "Bài học" sáng đúng |
| 7 | "Ai" trong lịch sử | Lưu `actor_id` + `actor_email` (lấy từ `auth.jwt() ->> 'email'` lúc ghi) trong `lesson_status_event` | Điều phối viên (ủy quyền) — tránh đọc `auth.users` |
| 8 | Checklist lưu khi nào? | Một form: 6 checkbox + chọn nguồn + chọn giấy phép, nút **Lưu checklist**; nút **Xuất bản** riêng, chỉ bật khi dữ liệu đã lưu đủ điều kiện | Điều phối viên (ủy quyền) — đơn giản, không cần JS cho lưu |
| 9 | Dashboard cập nhật ngay | Server action gọi `revalidatePath`/`refresh` theo docs Next 16.4 (cooking chốt API) cho `/admin/dashboard`, `/admin/lessons`, trang chi tiết | Suy ra từ AC |
| 10 | Cờ `NOIDI_ADMIN_PIPELINE` có chặn xuất bản? | Không — đây là thao tác DB, chạy cả trên bản deploy | Suy ra từ kiến trúc |

## 4. Phạm vi

**Trong phạm vi:**

- Migration: bảng `lesson_review`, `lesson_status_event` (RLS: chỉ admin đọc, không ai ghi trực tiếp), RPC ghi, nới `source/license`, mở rộng giá trị `license`, CHECK khi published, policy đọc bài archived cho người đang học dở; cập nhật `database.types.ts`.
- `/admin/lessons`: hai nhóm Đang sản xuất · Trên hệ thống (tab link), lọc Tất cả · Nháp · Đã xuất bản · Đã gỡ; trạng thái rỗng, lỗi DB.
- `/admin/lessons/system/[slug]`: thông tin, transcript (người nói, câu, bản dịch), lịch sử trạng thái, form checklist + nguồn/giấy phép, nút Xuất bản (có lý do khi bị chặn), nút Gỡ bài + hộp xác nhận.
- Server action + test Vitest; pgTAP cho RLS/RPC; e2e Playwright luồng gỡ → xuất bản lại (chạy local).

**Ngoài phạm vi:** xem trước bằng trình phát (E03-US04); sửa câu/bản dịch/timestamp (E03-US03, E01-US03); đẩy gói lên DB `lesson publish --draft` (E01-US04); Thư viện người học (E02-US02); trường `attribution` cho CC BY; xóa bài.

**Anti-goal:** admin bấm Xuất bản được một bài thiếu checklist/giấy phép (hoặc người học đọc được bài nháp) dù giao diện trông đúng — tức chỉ chặn ở UI.

## 5. Giải pháp

Toàn bộ quy tắc nghiệp vụ nằm trong RPC Postgres `security definer` (search_path rỗng, kiểm `is_admin()` đầu hàm, khóa dòng `lesson` bằng `for update`, ném lỗi có mã/thông điệp ổn định). Server action là lớp mỏng: `requireAdmin` → kiểm đầu vào → gọi RPC → ánh xạ lỗi sang chữ tiếng Việt → làm mới trang. UI là server component; chỉ hộp xác nhận gỡ bài và trạng thái gửi form là client component.

Điều kiện xuất bản (hàm thuần TS `publishBlockers()` dùng cho UI, RPC kiểm lại trong SQL): đủ 6 mục checklist của phiên bản hiện hành, có nguồn, có giấy phép, giấy phép thuộc `owned, consent, contract, public-domain, cc-by, cc-by-sa`, và tồn tại `lesson_content` của phiên bản hiện hành.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Server action dùng service role (`SUPABASE_SECRET_KEY`) để update | Quy tắc chỉ ở tầng app; lộ khóa bí mật cho web; bỏ qua RLS |
| Policy UPDATE cho admin trên `lesson` | Admin sửa được mọi cột qua client; khó ép điều kiện checklist + ghi lịch sử nguyên tử |
| Checklist lưu JSONB trong `lesson` | Không gắn được với phiên bản, mất lịch sử khi có phiên bản mới |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - `lesson_review(lesson_id, version, listened, timing, translation, tests, source_license, no_internal bool default false, updated_by uuid, updated_at)` PK `(lesson_id, version)`, FK `(lesson_id, version) → lesson_content`.
  - `lesson_status_event(id bigint identity, lesson_id, version, from_status, to_status, actor_id, actor_email, created_at)`.
  - `lesson.source`, `lesson.license` bỏ NOT NULL; license thêm 4 giá trị NC/ND; CHECK `status <> 'published' or (source is not null and license in (6 giá trị thương mại))`.
  - RLS: hai bảng mới chỉ admin SELECT; revoke insert/update/delete. Policy mới trên `lesson`/`lesson_content`: `status = 'archived' and exists lesson_progress của auth.uid()`.
- **API / server:** RPC `save_lesson_review(p_lesson_id, p_version, p_items jsonb, p_source, p_license)`, `publish_lesson(p_lesson_id, p_version)`, `archive_lesson(p_lesson_id)` — grant execute chỉ `authenticated`; server action `saveReview`, `publishLesson`, `archiveLesson` trong `src/app/admin/lessons/system/actions.ts`; DAL `listSystemLessons(status?)`, `getSystemLesson(slug)`.
- **UI:** tab nhóm + chip lọc trên `/admin/lessons`; bảng (md+) / thẻ (mobile) với tiêu đề, CEFR, giọng, thời lượng, trạng thái, phiên bản, cập nhật; trang chi tiết 4 khối (Thông tin, Kiểm duyệt, Transcript, Lịch sử). Chữ chính: "Trên hệ thống", "Kiểm duyệt phiên bản v{n}", "Lưu checklist", "Xuất bản", "Gỡ bài", "Gỡ bài này khỏi Thư viện?", lý do chặn ("Còn {n} mục checklist chưa đánh dấu", "Chưa có nguồn", "Chưa có giấy phép", "Giấy phép {x} không cho dùng thương mại").
- **Dịch vụ ngoài, biến môi trường:** không có biến mới; dùng Supabase local hiện có.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Chỉ admin xem và đổi trạng thái; kiểm ở server | DAL/action `requireAdmin`; RPC kiểm `is_admin()`; bảng mới chỉ admin đọc | pgTAP: người học/anon gọi RPC → lỗi 42501, không đọc được bảng mới; Vitest: action gọi `requireAdmin` trước RPC |
| Xuất bản chỉ bật khi checklist đủ + có nguồn, giấy phép; NC/ND chặn kèm lý do | `publishBlockers()` cho UI; RPC + CHECK trong DB | Vitest `publishBlockers`; pgTAP: publish thiếu mục/thiếu giấy phép/`cc-by-nc` → lỗi; e2e: nút disabled kèm lý do |
| Checklist theo phiên bản | PK `(lesson_id, version)`; RPC dùng `lesson.version` hiện hành, từ chối `p_version` cũ | pgTAP: tạo v2 + đổi `lesson.version` → publish bị chặn tới khi tick lại |
| Gỡ bài: không còn trong Thư viện; người đang học dở mở được bản cũ | `archived`; policy đọc theo `lesson_progress` | pgTAP: người học có progress đọc được bài archived + content; người khác không |
| Người học không đọc bài draft/archived qua API | RLS hiện có + test mới | pgTAP (bổ sung cho 06) |
| Dashboard cập nhật ngay | Action làm mới `/admin/dashboard` + `/admin/lessons` | e2e: gỡ → dashboard "Đã gỡ" +1; xuất bản lại → về như cũ |
| Kỳ vọng "Bạn tự kiểm tra được" | Nhóm Trên hệ thống thấy 2 bài seed | e2e `e01-us05-review-publish.spec.ts` + kiểm tay |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi API bằng khóa công khai + phiên người học (`rpc('publish_lesson')`, `update lesson`, `insert lesson_review`) | Bị từ chối (42501), không đổi gì | pgTAP |
| Hai tab: tab A còn hiện v1, bài đã lên v2 → bấm Xuất bản ở tab A | RPC so `p_version` với `lesson.version`, từ chối "Bài đã có phiên bản mới, tải lại trang" | pgTAP + Vitest ánh xạ lỗi |
| Bỏ tick một mục sau khi đã xuất bản | Bài vẫn published (checklist chỉ là điều kiện lúc xuất bản); ghi chú trong UI | pgTAP |
| Hàm `security definer` bị lợi dụng qua `search_path` hoặc tham số slug/license lạ | `set search_path = ''`, tên bảng đầy đủ schema; license ngoài danh sách → lỗi CHECK | pgTAP + review SQL |
| Thiếu kết nối DB / slug không tồn tại | Thông báo lỗi tiếng Việt / `notFound()` | Vitest DAL + tay |
| Cổng chặn khi thiếu biến môi trường | Không có cổng env mới; không đăng nhập → redirect login (proxy + `requireAdmin`) | e2e hiện có |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Nới NOT NULL `source/license` làm kiểu TS đổi thành nullable, ảnh hưởng code đọc cũ | `npm run db:types`, sửa chỗ đọc; CHECK bảo đảm bài published luôn có |
| Slug bài local trùng `system` bị route tĩnh che | Ghi chú; xác suất thấp, slug thật luôn có hậu tố CEFR |
| API làm mới cache của Next 16.4 khác dữ liệu huấn luyện | Cooking đọc `node_modules/next/dist/docs/` trước khi chốt |
| Seed published không có checklist → xuất bản lại cần tick đủ | Đúng luồng; ghi vào hướng dẫn kiểm tay |

## 10. Chia bước lớn

1. Migration + RPC + pgTAP + `db:types`.
2. DAL + hàm thuần (`publishBlockers`, ánh xạ lỗi) + Vitest.
3. Server action + Vitest.
4. UI danh sách (nhóm, lọc) và trang chi tiết.
5. e2e + kiểm tra UI 375/768/1280.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — không có mới
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review
- [x] Không còn câu hỏi mở
