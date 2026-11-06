---
id: E01-US05
verdict: changes-requested
round: 1
reviewer: claude
updated: 2026-11-06
---

# Review · E01-US05 · vòng 1

## Tóm tắt

Phần web (DAL, server action, UI, Vitest) gọn, đúng spec, và kiểm quyền ở server trước mọi việc. RPC `security definer` làm đúng: kiểm `is_admin()` trước tiên, có `search_path = ''`, tên bảng ghi đủ schema, khóa dòng bằng `for update`, và `revoke`/`grant` đúng chỗ. Có một lỗ hổng mà client tự vượt rào được, vi phạm AC5: policy "người đang học đọc bài archived" tin vào `lesson_progress`, mà người học **tự chèn hoặc sửa được** `lesson_progress` cho bất kỳ `lesson_id` nào (policy cũ chỉ kiểm `user_id = auth.uid()`). Hậu quả là người học nào biết id của bài đã gỡ cũng đọc được bài và nội dung của nó qua API. E2E và UI chưa chạy được; tôi chỉ đánh giá bằng cách đọc code.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1. Chỉ admin xem và đổi trạng thái; kiểm ở server | đạt | `requireAdmin` ở `src/app/admin/lessons/system/actions.ts:39,55,66` (chạy trước validation và RPC), `src/features/admin/data.ts` (`listSystemLessons`, `getSystemLesson`); RPC kiểm `is_admin()` ở `supabase/migrations/20261106130000_lesson_review_publish.sql:106,142,174`; pgTAP `07:30-34,44`; Vitest "kiểm admin trước validation và RPC…"; e2e bước người học bị chuyển trang (`tests/e2e/e01-us05-review-publish.spec.ts:148-151`, chưa chạy) |
| 2. Xuất bản chỉ bật khi checklist đủ + có nguồn, giấy phép; giấy phép NC bị chặn kèm lý do | đạt | `publishBlockers` `src/features/admin/review.ts:14-27`; nút disabled + `aria-describedby` `src/features/admin/components/status-actions.tsx:35-41`; DB chặn `migration:151-157` và CHECK `:27-28`; pgTAP `07:21-22,51-57`; Vitest "chỉ xuất bản khi có đủ dữ liệu đã lưu"; e2e `:126-137` (chưa chạy) |
| 3. Checklist theo phiên bản; phiên bản mới thì làm lại | đạt | Khóa chính `(lesson_id, version)` `migration:43`; `stale_version` `:109,145`; pgTAP `07:58,67-70`; form có `key` theo phiên bản (`system/[slug]/page.tsx:47`) |
| 4. Gỡ bài: không còn trong Thư viện; người đang học dở vẫn mở được bản cũ | đạt một phần | Policy `migration:76-87`; pgTAP `07:27-28,38-39`. Thư viện chưa có (E02-US02). Policy hiện cho cả người **chưa** học đọc bài, xem phát hiện #1 |
| 5. Người học không đọc được bài draft/archived qua API (test RLS tự động) | chưa đạt | Draft thì đạt (`07:29`). Archived bị vượt rào qua `lesson_progress`, xem #1; pgTAP chưa có ca này |
| 6. Dashboard cập nhật số bài ngay sau khi đổi | đạt (theo code) | `revalidatePath("/admin", "layout")` `actions.ts:33`; Vitest "thành công làm mới toàn bộ layout admin"; e2e `:122-123,145-146` chưa chạy được |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (`node scripts/agents/verify.mjs`) |
| types | đạt |
| test | đạt |
| build | đạt (schema, seed, skills, pipeline cũng đạt) |
| pgTAP | điều phối viên báo đạt (`supabase test db`); reviewer không chạy lại |
| e2e | chưa chạy được (dev server ở 8050 treo ở bước đăng nhập); chỉ đọc spec |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa |
| --- | --- | --- | --- | --- | --- |
| 1 | blocker | `supabase/migrations/20261106130000_lesson_review_publish.sql:76-87` cùng policy `lesson_progress: chủ nhân thêm/sửa` ở `20261103120100_rls_and_storage.sql:38-43` | Client tự vượt rào. Người học dùng khóa công khai và phiên của mình chạy `insert into lesson_progress (user_id, lesson_id, step) values (auth.uid(), '<id bài đã gỡ>', 'listen')`. FK không đi qua RLS, và policy insert chỉ kiểm `user_id`. Sau đó hai policy mới cho người này đọc `lesson` và mọi `lesson_content` của bài archived. Người học cũng có thể `update` một dòng progress sẵn có, đổi `lesson_id` sang bài archived. Id của bài từng published thì người học đã thấy trong Thư viện. Vi phạm AC5, và làm hỏng đúng mục đích của việc gỡ bài vì lý do giấy phép. | Viết migration mới. (a) Thay policy insert của `lesson_progress` bằng `with check ((select auth.uid()) = user_id and exists (select 1 from public.lesson l where l.id = lesson_id and l.status = 'published'))`. (b) Chặn đổi `lesson_id` khi update: `revoke update on public.lesson_progress from authenticated; grant update (step, position_ms, listen_passes, completed_at) on public.lesson_progress to authenticated;`, hoặc dùng trigger `before update` raise khi `new.lesson_id <> old.lesson_id`. Kiểm tra trước: upsert của client sau này không ghi cột `lesson_id`/`user_id` trong phần `do update`. Thêm pgTAP: người học C insert progress cho `r-archived` thì nhận 42501, rồi vẫn đếm 0 dòng `lesson`/`lesson_content` archived; người học B update `lesson_id` thì bị từ chối; B vẫn update `position_ms` của bài archived được (AC4). | điều phối viên |
| 2 | minor | `supabase/tests/07_lesson_review_publish.test.sql` | Thiếu vài ca trong Trọng tâm review và hợp đồng RPC: người học/admin `update public.lesson set status='published'` trực tiếp (kỳ vọng 0 dòng đổi, vì không có policy update); admin `archive_lesson` thành công + ghi lịch sử; `invalid_transition` (archive bài draft, publish bài published); `invalid_items`; 23514 khi `save_lesson_review` đặt giấy phép NC hoặc bỏ nguồn trên bài đang published ("bỏ tick sau khi published thì bài vẫn published" cũng chưa có ca). | Thêm khoảng 6–8 ca `throws_ok`/`is`/`lives_ok` và tăng `plan(n)`. | điều phối viên |
| 3 | minor | `tests/e2e/e01-us05-review-publish.spec.ts:129-146` | Test không chạy lại được nếu không reset DB: sau lần chạy đầu, `standup-delay-b1` còn `lesson_review` đủ 6 mục, nên lần sau không thấy "Còn 6 mục checklist chưa đánh dấu." và nút Xuất bản bật ngay. Cooking ghi "Trạng thái DB cuối cùng giống ban đầu", nhưng thực tế không như vậy. | Ở cuối test (hoặc trong `finally` khi bài đang published), bỏ tick cả 6 mục rồi "Lưu checklist"; việc này hợp lệ vì bài published vẫn giữ published. Hoặc ghi rõ e2e yêu cầu `db:reset` trước khi chạy. | điều phối viên |
| 4 | minor | `src/features/admin/components/review-form.tsx:18` | React 19 tự reset form không kiểm soát sau khi action chạy xong, kể cả khi action trả `{status:"error"}`. Gặp `stale_version` hay 23514 thì các tick và lựa chọn chưa lưu quay về giá trị đã lưu, người dùng phải chọn lại. | Chấp nhận được với `stale_version` (đằng nào cũng phải tải lại). Với 23514 thì nên giữ giá trị: có thể trả lại giá trị đã gửi trong state rồi dùng làm `defaultChecked`/`defaultValue`, hoặc ghi chú hành vi này. | implementer |
| 5 | nit | `src/app/admin/lessons/system/[slug]/page.tsx:22` | Trang lỗi DB dùng tiêu đề `copy.info` ("Thông tin"), không nói rõ đang ở đâu. | Dùng `adminCopy.lessons` hoặc một chuỗi kiểu "Kiểm duyệt bài". | điều phối viên |
| 6 | nit | `src/features/admin/components/lesson-group-tabs.tsx:15` | Chip lọc chưa chọn không có trạng thái hover (tab thì có `hover:bg-sun`). Spec không yêu cầu. | Thêm `hover:border-ink/40` nếu muốn đồng bộ. | điều phối viên |
| 7 | nit | `migration:18-25` | `is_commercial_license` vẫn để `execute` cho `anon` qua PostgREST. Vô hại (hàm thuần, immutable). | Có thể `revoke execute … from public, anon` cho gọn bề mặt API. | điều phối viên |

Đã kiểm, không có vấn đề:

- RPC dùng `set search_path = ''`, mọi tên bảng có `public.`, `is_admin()` gọi đầu tiên.
- `revoke execute` khỏi `public, anon` rồi chỉ `grant` cho `authenticated`.
- `lesson_review` và `lesson_status_event` bật RLS, chỉ admin đọc; client không có quyền ghi ở mức bảng (pgTAP `07:33-35`).
- Tác nhân lấy từ `auth.uid()`/JWT, không lấy từ form.
- Không có policy update cho `lesson`, nên cả admin cũng chỉ đổi trạng thái được qua RPC.
- Server action kiểm UUID, phiên bản, nguồn và giấy phép thuộc danh sách trước khi gọi RPC.
- DAL đọc nội dung, checklist và lịch sử song song (`Promise.all`) và bọc `cache` (`async-parallel`, `server-cache-react`).
- `blockers` tính ở server (`rerender-derived-state`).
- `searchParams` chỉ await bên trong `Suspense`.
- Không dùng secret key; không thêm thư viện; không sửa file trong mục "Không được làm".

Mốc diff của vòng này: `a2687ec..47bfbf0`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/admin/lessons?group=system` | không kiểm được | không kiểm được | không kiểm được | Playwright MCP không kết nối (CONNECT_TIMEOUT); dev server treo. Đọc code: bảng `md:block`, thẻ `md:hidden`, lớp đúng spec 6.1 |
| `/admin/lessons/system/[slug]` | không kiểm được | không kiểm được | không kiểm được | Đọc code: `dl md:grid-cols-2`, select `w-full md:max-w-sm`, dialog `max-w-md` theo mẫu, Hủy được focus trước |

## Xử lý sau vòng 1 (điều phối viên)

| # | Trạng thái | Ghi chú |
| --- | --- | --- |
| 1 | đã sửa | Đã kiểm chứng: đúng. Insert `lesson_progress` giờ chỉ được cho bài published (hàm `lesson_is_published` là security definer để tránh vòng đệ quy RLS giữa `lesson` và `lesson_progress`). Thêm trigger `lesson_progress_keep_keys` để không đổi được `user_id`/`lesson_id`. Chọn trigger thay cho grant theo cột để upsert sau này vẫn chạy. Thêm pgTAP. |
| 2 | đã sửa | Thêm 12 ca pgTAP: sửa thẳng `lesson`, `archive_lesson` thành công, 2 ca `invalid_transition`, `invalid_items`, 23514 trên bài published, bỏ tick sau khi xuất bản. |
| 3 | đã sửa | Cuối e2e bỏ tick cả 6 mục rồi lưu lại. |
| 4 | hoãn | Form tự reset khi lỗi (`stale_version`, 23514) là hành vi của React 19. Các lỗi này đều bảo tải lại trang, nên mất phần đã tick ở lần đó là chấp nhận được. Ghi lại để làm ở story sửa nội dung sau. |
| 5 | đã sửa | Trang lỗi DB lấy slug làm tiêu đề. |
| 6 | đã sửa | Thêm `hover:border-ink/40 hover:bg-mist` cho chip lọc. |
| 7 | đã sửa | `revoke execute … from public, anon` cho `is_commercial_license`; grant cho `authenticated` và `service_role`. |

Xác minh: `supabase db reset` + `supabase test db` đạt (07 có 36 ca); `verify.mjs lint types test` đạt.
