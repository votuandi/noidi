
## Codex · implement · 2026-11-08 09:47

### Các bước đã xong (số bước + file đã đổi)

Đã hoàn tất và đánh `[x]` **6/6 bước** trong `cooking.md`:

1. `controls.ts`, `controls.test.ts`, `src/content/player.ts`.
2. `lesson-player.tsx`.
3. `progress.ts`, `progress.test.ts`, `/api/progress/route.ts` và test.
4. `player/data.ts`, `learner-player.tsx`, trang `learn/page.tsx`, `learn/not-found.tsx`, trang giới thiệu bài.
5. `admin/preview.ts` và test, `admin/data.ts`, trang preview, Audio và bài hệ thống.
6. Hai file E2E `e03-us04-player*.spec.ts`, `docs/context/architecture.md`.

### Lệnh xác minh

Chạy bằng `node scripts/agents/verify.mjs`:

- **Đạt:** lint, types, test, schema, seed, skills, pipeline.
- **Build: chưa xác minh được.** Lệnh bị timeout sau 120 giây, mã `124`, không có thông báo lỗi chi tiết.
- **E2E, hiệu năng 4G và UI:** chưa xác minh được trong sandbox; cần môi trường dịch vụ local theo cooking.

### Chặn

### Ghi chú cho reviewer

- Đã xử lý audio kết thúc khi đang lặp câu cuối; E2E chờ DB lưu đúng vị trí câu 3 trước khi reload.
- Ruling: dùng slug làm tiêu đề preview khi `lesson === null` — hợp đồng không trả tiêu đề riêng lúc thiếu audio — cái giá nếu sai: trạng thái này hiển thị slug thay tên bài.
- Không sửa các thay đổi có sẵn trong `content/lessons/clarify-requirement-b1/`. Không commit, push hoặc đổi nhánh.

### Kiểm tra UI

Môi trường: production build :8051, Chromium (Playwright của repo), bài DB `standup-delay-b1`. Ảnh: `docs/work/E03-US04/screens/` (`intro|learn|preview|system-<khổ>.png`, thêm `learn|preview-<khổ>-{playing,repeat,ab-waitB,ab-active,speed075,focus}.png`). Audio phát được thật trong trình duyệt.

| Màn hình | 375 | 768 | 1280 |
| --- | --- | --- | --- |
| `/lesson/standup-delay-b1` | Đạt: "Bắt đầu" là link tới `/lesson/standup-delay-b1/learn`, không disabled; không cuộn ngang | Đạt | Đạt |
| `/lesson/.../learn` | Đạt: section `bg-mist` (rgb 234,241,255), `rounded-3xl` 24px, `p-5` 20px, gap 16px; nút Phát 64px bg azure (24,87,240), ◀▶ 48px; Lặp/A–B/tốc độ cao 44px; nhóm tốc độ `overflow-x:auto` (scrollW 375 > clientW 295) nên chỉ cuộn trong nhóm, trang scrollW = 375; Lặp bật bg ink (10,34,89) + `aria-pressed=true`; A–B chờ B hiện "Chọn câu B", active hiện "A–B: câu 6–6"; chọn 0.75× có `aria-checked` + bg azure; không có dòng phím tắt (display:none) | Đạt: `p-6` 24px; hàng Lặp+A–B và nhóm tốc độ cùng một hàng; phím tắt vẫn ẩn | Đạt: dòng "Phím tắt: …" hiện (display:block), đúng chữ spec |
| `/admin/lessons/standup-delay-b1/preview?source=db` | Đạt: breadcrumb Quản trị › Bài học › tiêu đề, banner "Xem như người học · không lưu tiến độ", chip "Bản trong DB · published", player đủ trạng thái như trên; không cuộn ngang trang | Đạt | Đạt (banner rộng full, player `max-w-3xl`) |
| `/admin/lessons/system/standup-delay-b1` | Đạt: có link "Xem như người học" → `/admin/lessons/standup-delay-b1/preview?source=db` | Đạt | Đạt |

A11y: mọi nút có tên truy cập (Câu trước, Phát, Câu sau, Lặp câu, Lặp đoạn A–B, Vị trí phát, 0.5×…1.25×); thứ tự Tab đúng spec (Vị trí phát → Câu trước → Phát → Câu sau → Lặp câu → A–B → tốc độ; ◀ bị bỏ qua khi disabled ở câu 1, ▶ khi ở câu cuối); focus ring `outline 3px solid rgb(255,122,26)` thấy ở mọi nút; vùng chạm nhỏ nhất 44×44 (nút "1×").

Console: không có lỗi/cảnh báo; request thất bại duy nhất `/login net::ERR_ABORTED` (điều hướng sau đăng nhập, vô hại), không có HTTP ≥ 400.

Chỗ lệch (không ai chặn merge):
- Thấp: chip nguồn preview hiển thị trạng thái thô tiếng Anh "Bản trong DB · published" (spec `db(status)` không nói rõ; trang thông tin cùng route dùng "Đã xuất bản"). Cân nhắc map nhãn tiếng Việt.
- Thấp: ở ≥768 nhãn "Tốc độ" nằm trên nhóm nút và dóng theo cột phải, nên hai cụm lệch hàng nhìn không thẳng (nhãn chiếm thêm chiều cao). Spec chỉ yêu cầu cùng một hàng; không sai spec.
- Thấp: preview có hai tiêu đề trùng chữ (tiêu đề `AdminPage` + h1 của khối thân) đúng theo spec, nhưng thành hai `h1` trong trang.
- Chưa thử: trạng thái loading, lỗi audio + "Thử lại", bài local chưa có audio (không tái tạo được trên dữ liệu seed hiện tại).

## Điều phối viên · xác minh · 2026-11-08

- `node scripts/agents/verify.mjs`: đạt cả 8 bước (lint, types, test, schema, seed, skills, pipeline, build).
- E2E `e03-us04-player.spec.ts` trên production build :8051 (DB local reset): 3/3 đạt.
- Perf 4G (150 ms, 1.6 Mbps, chờ 1 s tải trước): bấm Phát → `playing` = 9.1 / 11.2 / 10.7 ms, trung vị 10.7 ms (ngưỡng 1000 ms).
- Sửa sau kiểm tra UI: chip nguồn dùng `adminCopy.statuses` (tiếng Việt); tiêu đề thân trang xem trước đổi `h1` → `h2` (AdminPage đã có `h1`). Build + E2E chạy lại đạt.
- Chấp nhận Ruling của Codex (slug làm tiêu đề khi thiếu audio).
- Chưa tái tạo bằng tay: trạng thái loading, lỗi tải kèm "Thử lại", bài local thiếu audio (có unit test cho chọn nguồn).

### Kiểm tra UI — bài local (sau review vòng 1)

Môi trường: production build :8051, Chromium của repo (script tạm trong scratchpad, đã không đưa vào repo), admin `ui-e03-local@example.com` (đã thu hồi quyền sau khi chạy). Ảnh: `docs/work/E03-US04/screens/local-*.png`.

| Màn hình | 375 | 1280 |
| --- | --- | --- |
| `/admin/lessons/clarify-requirement-b1/audio` | Đạt. Audio hợp lệ; không còn `<audio controls>` (0), có vùng "Trình phát bài nghe" "Câu 1/12 · Priya"; nút "Xem như người học" -> `/admin/lessons/clarify-requirement-b1/preview`. | Đạt, thêm dòng phím tắt. |
| `/admin/lessons/clarify-requirement-b1/preview` | Đạt. Banner "Xem như người học · không lưu tiến độ", chip "Bản đang sản xuất", "Câu 1/12 · Priya" (tên thật). Phát: `src=/admin/lessons/clarify-requirement-b1/audio/file/audio.m4a?v=...`, chạy được (paused=false, không lỗi media). Câu sau -> "Câu 2/12 · Minh". Nút Phát 64 px. Không cuộn ngang. | Đạt tương tự. |
| `/admin/lessons/push-back-deadline-b2/preview`, `standup-update-a2/preview` | Đạt: "Bài chưa có audio. Tạo audio ở tab Audio." + nút "Mở tab Audio" -> `/admin/lessons/<slug>/audio`. | Đạt. |

Request `/api/progress` khi phát/đổi câu/dừng/rời trang: 0. Console error/warning: 0. Response >= 400: 0. Bài local chưa có trong DB: không có link chuyển nguồn (đúng).

Lệch nhỏ (không chặn):
- Thấp: ở 375 hàng chip tốc độ bị cắt ngang ở "1.1×" (1.25× nằm ngoài khung, cuộn ngang trong hàng). Cần xác nhận spec cho phép cuộn hay phải xuống dòng.
- Thấp: trang preview hiện tiêu đề bài hai lần (h1 và h2 trong trình phát) ở cả hai khổ.
- Thấp: dòng "Phím tắt" ẩn ở 375 (hợp lý cho cảm ứng).
- Lưu ý: tab Audio báo bài ngoài khung B1 (54,9 giây; 165 từ/phút) — dữ liệu, không phải lỗi UI.
