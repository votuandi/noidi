
## Codex · implement · 2026-11-12 22:11

### Các bước đã xong (số bước + file đã đổi)

Đã đánh `[x]` **6 bước: 1–5 và 7** trong `docs/work/E03-US02/cooking.md`.

- **1:** `passes.ts`, `passes.test.ts`, `src/content/listening.ts`.
- **2:** `player/progress.ts`, `/api/progress/route.ts` và tests.
- **3:** `/api/listen-pass/route.ts`, `route.test.ts`, `player/data.ts`.
- **4:** `lesson-player.tsx`, `learner-player.tsx`.
- **5:** tạo `use-vocab-save.ts` và 6 component listening; xóa `lesson-steps.tsx`.
- **7:** `admin/data.ts`, dashboard và `src/content/admin.ts`.

Đã viết code nhưng **chưa đánh `[x]`**:

- **6:** nối `LessonFlow` vào trang học và preview; build chưa xác minh được.
- **8:** tạo E2E E03-US02, cập nhật E2E vocab/player và `docs/context/architecture.md`; E2E chưa chạy.

### Lệnh xác minh

Đã chạy `node scripts/agents/verify.mjs` với giới hạn thời gian:

| Kiểm tra | Kết quả |
|---|---|
| lint, types, test | Đạt |
| schema, seed, skills, pipeline | Đạt |
| build | Chưa xác minh: hết thời gian, mã `124`; lần chẩn đoán dừng tại “Creating an optimized production build…” |
| DB, E2E | Chưa xác minh: cần Docker/DB và dev server ngoài sandbox |

### Chặn

### Ghi chú cho reviewer

- Ruling: callback UI gọi trực tiếp; handler bàn phím giữ `useEffectEvent` — React lint cấm gọi Effect Event từ sự kiện UI — cái giá nếu sai: cần rà lại vòng đời callback.
- Ruling: nối tối thiểu trang và dữ liệu preview cùng bước 5 — xóa `LessonSteps` gây lỗi import, còn preview phụ thuộc dữ liệu bước 7 — cái giá nếu sai: diff giữa các bước phụ thuộc nhau.
- Ruling: dùng “đã mở” cho trạng thái đọc màn hình `open` — spec yêu cầu trạng thái nhưng chưa cung cấp chuỗi này — cái giá nếu sai: cần chỉnh copy.
- Đáp án đúng không truyền xuống props người học.
- Giữ nguyên các thay đổi nội dung bài học có sẵn trong workspace. Không cài gói, commit, push hoặc đổi nhánh.

### Kiểm tra UI

Build production :8051, Playwright (playwright-core của repo), tài khoản `e2e-ui-*` (admin đã thu hồi). Ảnh: `docs/work/E03-US02/screens/`.

| Màn | 375 | 768 | 1280 |
| --- | --- | --- | --- |
| `/lesson/standup-delay-b1/learn` (vocab, lượt 1, sau Xong, lượt 2, Shadowing) | Lệch: trang tràn ngang 767 px (B1). Còn lại đạt: 7 mục, cuộn ngang trong thanh, `aria-current` đúng, chuỗi đúng, lưới 5 cột 53x44 vừa khung | Lệch: trang tràn ngang 779 px (B1) | Đạt |
| `/admin/lessons/standup-delay-b1/preview?source=db` | Lệch B1 (767 px). Đạt: dòng "Xem trước — không ghi tiến độ", mọi bước bấm được, lượt 2 có "Sửa timestamp", không có nút "Bài dễ?" | Lệch B1 (779 px) | Đạt |
| `/admin/dashboard` | Đạt: section "Người học" sau "Trên hệ thống", ô `bg-mist` r16 p20, nhãn 14 px, số 36 px/800, 1 cột | Đạt, 3 cột | Đạt, 3 cột |

Console: không có lỗi hay cảnh báo. Request thất bại duy nhất: `/media/.../audio.m4a` bị hủy khi tua (không phải lỗi) và `/login` (chuyển hướng).

**Lệch**

- B1 (chặn): `<ol>` trong `src/features/listening/components/step-bar.tsx:12` không có `relative`, nên các `sr-only` (absolute) thoát khỏi vùng cắt `overflow-x-auto` và đẩy `scrollWidth` trang lên 767 (375) / 779 (768). Đã thử thêm `position:relative` cho `ol` trên trang thật: về 375, hết lệch. Sửa: thêm `relative` vào `<ol>`.
- B2 (nên sửa): nút "Xong lượt N" không có `aria-describedby`. `listen-pass-view.tsx:57` truyền `aria-describedby={hint}` nhưng `src/components/ui/button.tsx:4` chỉ nhận `aria-label`, nên prop bị bỏ; gợi ý "Nghe tới cuối bài…" không gắn với nút tắt. Sửa: cho `Button` nhận và chuyển tiếp `aria-describedby`.
- B3 (nhỏ): chữ cái đầu "Bài test" ở lượt 2 là `<button>` (mở bước "sắp có") còn "Tổng kết" là `<span aria-disabled>`. Spec cho phép mở "Bài test" nên không phải lỗi, ghi nhận để xác nhận chủ đích.
- B4 (nhỏ, ngoài story): link logo "NóiĐi" ở header cao 36 px (<44).
- B5 (nhỏ, chưa chắc): khi đo, outline phím Tab trên nút `Button` (`transition-all`) đọc ra màu trắng khi đang chuyển tiếp; các phần tử khác đều tangerine 3 px, offset 3 px. Nên đặt `transition-[…]` không gồm outline nếu thấy chớp.

**Đạt:** chuỗi tiếng Việt khớp spec; lượt 1 không có Lặp câu/A–B, phụ đề Tắt, nút Xong bị tắt tới khi tua hết rồi bật; câu ý chính có icon (XCircle/CheckCircle2) kèm chữ; tự đánh giá 5 mức; lượt 2 phụ đề Tiếng Anh + Lặp câu + A–B + "Bài dễ? Làm bài test luôn"; chip "Sắp có" ở Bài test/Tổng kết; Shadowing mở được; vùng chạm mục thanh bước và nhãn đánh giá ≥ 44 px; focus tangerine.

## Điều phối viên · xác minh · 2026-11-13

- `node scripts/agents/verify.mjs` (lint, types, test, schema, seed, skills, pipeline, build): ĐẠT. `npm run db:check`: ĐẠT.
- Vòng sửa e2e (Codex hết hạn mức, điều phối viên tự sửa, chỉ file test): helper `tests/e2e/helpers/listening.ts` (`seekToEnd` làm tròn theo step 100 ms — nguyên nhân "Malformed value"; `openStep`; `setListenPasses`), cập nhật e03-us02 (bấm "Bỏ qua" chờ thay vì đếm; kiểm nhãn bước theo listitem), e03-us03 (vào thẳng lượt 2; preview mở "Nghe 2"), e03-us04, e05-us01 (mở bước Shadowing).
- E2E trên build production :8051, chạy từng spec: e03-us02 3/3, e03-us01 12/12, e03-us03 4/4, e03-us04-player 3/3, e05-us01 6/6, e01-us08 4/4 — ĐẠT. e02-us02-library 6/7: test "giới thiệu bài…" chờ nút "Bắt đầu" bị tắt, đã sai từ E03-US04 (nay là link); không thuộc story này.
- Sau Kiểm tra UI: sửa B1 (`relative` cho `<ol>` thanh bước — sr-only tuyệt đối gây tràn ngang 375/768), B2 (`Button` chuyển tiếp `aria-describedby`). B3 đúng spec (Bài test mở được sau lượt 1). B4, B5 ngoài phạm vi (logo header, `transition-all` của nút dùng chung). Lint/types/test/build lại: ĐẠT.
