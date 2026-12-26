---
id: E07-US02
verdict: approved
round: 1
reviewer: antigravity
updated: 2026-12-26
---

# Review · E07-US02 · vòng 1

## Tóm tắt

Triển khai đáp ứng đầy đủ cả 4 tiêu chí chấp nhận, đúng phạm vi `cooking.md`, bảo mật/phân quyền chặt chẽ (Origin, session, `withUser` + `user_id`, tính SM-2 hoàn toàn ở server với payload chặt 2 key, `for update`, lọc `l.status = 'published'` tường minh để admin không thấy bài nháp) và vượt qua toàn bộ bộ kiểm thử (45 unit test của story, `verify.mjs` 8/8, Playwright E2E 1/1). Không có phát hiện mức `blocker` hay `major`; chỉ có 1 ghi nhận `minor` (chưa có unit test riêng cho `VocabSpeakPractice`) và vài `nit` nhỏ không ảnh hưởng vận hành.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| AC1 · Thuật toán SM-2 rút gọn; lưu `ease`, `interval_days`, `due_at` | đạt | `src/features/vocab/sm2.ts:22-39`, `src/app/api/vocab/review/route.ts:29-46`, `src/features/vocab/sm2.test.ts`, `src/app/api/vocab/review/route.test.ts` |
| AC2 · Mặt trước thẻ là audio câu ngữ cảnh lấy từ bài; mặt sau là từ, IPA, nghĩa, câu | đạt | `src/features/vocab/components/vocab-review-session.tsx:172-209`, `src/features/vocab/components/vocab-review-session.test.tsx:69-79`, `tests/e2e/e07-us02-vocab-notebook.spec.ts:57-68` |
| AC3 · Danh sách sổ từ tìm kiếm được, xóa được, lọc theo bài | đạt | `src/features/vocab/components/vocab-notebook.tsx:89-113,157-162`, `src/features/vocab/notebook-filter.ts:24-34`, `src/app/api/vocab/[id]/route.ts`, `src/features/vocab/notebook-filter.test.ts`, `src/app/api/vocab/[id]/route.test.ts`, `tests/e2e/e07-us02-vocab-notebook.spec.ts:49-86` |
| AC4 · Từ lưu từ E03-US01 và E03-US05 đều vào đây | đạt | `src/features/vocab/notebook-data.ts:31-75` (đọc toàn bộ `vocab_item` với `approved`/`auto_dict`/`auto_ai`, fallback `lc.payload` cho bản ghi cũ), `src/features/vocab/notebook-data.test.ts:16-39` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (theo `implement-report.md`: `node scripts/agents/verify.mjs` 8/8) |
| types | đạt (theo `implement-report.md`: `node scripts/agents/verify.mjs` 8/8) |
| test | đạt (45/45 unit test của story + toàn bộ test trong `verify.mjs` + Playwright E2E `tests/e2e/e07-us02-vocab-notebook.spec.ts` 1/1) |
| build | đạt (theo `implement-report.md`: `node scripts/agents/verify.mjs` 8/8) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | minor | `src/features/vocab/components/vocab-speak-practice.tsx:19-82` | Khối luyện đọc to câu chấm phát âm chưa có unit test (xác nhận gửi `persist=0`, `mode=repeat`, xử lý lỗi micro/API và gọi `abort`/`cancel` khi unmount). | Có thể bổ sung unit test cho `VocabSpeakPractice` ở đợt dọn kỹ thuật tiếp theo. | implementer | |
| 2 | nit | `src/features/vocab/components/vocab-notebook.tsx:96` | Danh sách `data.lessons` dùng dữ liệu tĩnh từ lúc tải trang nên sau khi xóa hết từ của một bài, tên bài vẫn còn trong `<select>` cho tới khi tải lại (chọn vào vẫn hiện trạng thái rỗng + nút "Xóa bộ lọc" an toàn). | Suy ra danh sách bài từ state `items` hiện tại nếu muốn đồng bộ ngay sau khi xóa. | implementer | |
| 3 | nit | `src/features/vocab/components/vocab-notebook.tsx:101,152,157` | Các `<button>` tùy chỉnh (và trong `vocab-review-session.tsx:149,177,203`, `vocab-speak-practice.tsx:85`) chưa đặt `type="button"` tường minh; hiện không nằm trong `<form>` nên chưa gây lỗi. | Thêm `type="button"` để phòng ngừa nếu sau này bọc trong `<form>`. | implementer | |
| 4 | nit | `src/features/vocab/components/vocab-review-session.tsx:192` | Render `<p className="text-lg font-semibold">{current.meaningVi}</p>` kể cả khi `meaningVi` là `null`, tạo thẻ `<p>` rỗng. | Bọc điều kiện `{current.meaningVi && ...}` giống `WordList`. | implementer | |

Mốc diff của vòng này: `b7059c6..eb9c5a7`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/vocab` (danh sách sổ từ) | đạt | đạt | đạt | Xác minh qua Playwright E2E (`implement-report.md`); `AppNav` đã có `overflow-x-auto` tránh tràn ngang ở 375 px; dùng đúng token trong `globals.css`, vùng chạm `min-h-11`, có `lang="en"` và `aria-label` |
| `/vocab?mode=review` (mặt trước & mặt sau thẻ ôn) | đạt | đạt | đạt | Mặt trước không render chữ/nghĩa trong DOM; thanh tiến độ `role="progressbar"` đồng bộ `bg-mist`/`bg-azure`; lưới nút SM-2 2×2 trên mobile và 4 cột từ `sm:`; tôn trọng `useReducedMotion()` và `motion-reduce:transition-none` |
