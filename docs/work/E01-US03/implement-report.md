
## Codex · implement · 2026-11-08 14:48

### Các bước đã xong (số bước + file đã đổi)

- **Bước 1:** `arpabet_ipa.yaml`, `weak_forms.yaml`, `phonetics.py`, `test_lesson_phonetics.py`.
- **Bước 2:** `annotations.py`, `test_lesson_annotations.py`.
- Đã đánh `[x]` hai bước trong `cooking.md`.
- **Bước 3 đang dở:** sửa `generator.py`, `providers.py`, `lesson_fakes.py`; tạo `annotate_workflow.py`, `prompts/annotate.md`, `data/annotate.schema.json`; thêm test.

### Lệnh xác minh

- `node scripts/agents/verify.mjs pipeline`: **đạt** sau bước 1 và bước 2.
- Sau bước 3: **lỗi**, 286 passed, 3 failed:
  - Hai test thông báo provider không hợp lệ chưa chấp nhận `fake`.
  - `test_every_provider_has_key_env_and_default_model` yêu cầu mọi `key_env` kết thúc bằng `_API_KEY`, trái với `fake` có `key_env=""`.
- lint, types, test (Vitest), schema, seed, skills, build: **chưa chạy**.
- E2E: **chưa xác minh được**.

### Chặn

Bước 3 xung đột giữa spec provider giả và test hiện có trong `pipeline/tests/test_lesson_generator.py`. File này nằm ngoài Bản đồ thay đổi nên chưa sửa. Cần điều chỉnh phạm vi hoặc spec trước khi tiếp tục.

### Ghi chú cho reviewer

- Bước 3 chưa đánh `[x]`; bước 4–8 chưa thực hiện.
- Thời gian vocab giữ từ bản sửa tay được tính lại trong workflow sau `merge`, nơi có transcript.
- Không cài gói, commit, push, đổi nhánh hoặc sửa nội dung bài của người dùng.

## Codex · implement · 2026-11-08 14:56

### Các bước đã xong (số bước + file đã đổi)

- **Bước 3:** xác minh triển khai có sẵn; đánh `[x]` trong `cooking.md`.
- **Bước 4:** hoàn tất; sửa `lesson/cli.py`, `lesson/runs.py`; tạo `test_lesson_annotate_cli.py`; đánh `[x]`.
- **Bước 5 đang dở:** thêm annotation state/test, kiểu và runner annotate, tích hợp DAL/preview. Chưa đánh `[x]`.
- Chưa thực hiện bước 6–8.

### Lệnh xác minh (lint, types, test, schema, seed, skills, pipeline, build: đạt/lỗi, trích lỗi ngắn)

Chạy `node scripts/agents/verify.mjs lint types test schema seed skills pipeline build`.

- **Đạt:** lint, test, schema, seed, skills, pipeline.
- **Types lỗi:** `RunHistory` truy cập `voices`, `force` trên `AnnotateRunEntry`; `RunningScript` chưa nhận `AnnotateLock`.
- **Build chưa xác minh:** đã dừng sau nhiều phút không trả kết quả.
- Không chạy Docker/e2e.

### Chặn

Bước 5 vướng phạm vi: cooking yêu cầu thêm annotate vào `RunEntry` và dùng lại `RunHistory`, nhưng `run-history.tsx` chưa hỗ trợ annotate và nằm ngoài **Bản đồ thay đổi**. Đã gửi yêu cầu cho phép sửa file này; chưa nhận xác nhận nên dừng tại bước 5.

### Ghi chú cho reviewer

- Cây làm việc hiện **chưa đạt types**, chưa hoàn tất story.
- Test CLI bao phủ cổng audio, khóa, giữ/ghi đè bản dịch tay, lịch sử và duyệt chú thích.
- Không cài gói, commit, push, đổi nhánh hoặc ghi `implement-report.md`; không đụng nội dung bài của người dùng.

## Codex · implement · 2026-11-08 15:07

### Các bước đã xong (số bước + file đã đổi)

- **Bước 5 `[x]`:** xác minh phần kiểu/trạng thái/DAL có sẵn; sửa `run-history.tsx`, `script-run-panel.tsx` để nhận lượt annotate.
- **Bước 6 `[x]`:** sửa `actions.ts`, `actions.test.ts`, `pipeline/types.ts`; thêm action tạo, lưu, duyệt chú thích.
- **Bước 8 `[x]`:** thêm `e01-us03-annotate.spec.ts`; sửa `.env.example`, `architecture.md`.
- **Bước 7:** đã viết trang captions, ba component mới và cập nhật chữ, thanh bước, badge; giữ `[ ]` vì build chưa đạt.
- Đã cập nhật checklist trong `cooking.md`. Bước 1–4 đã được đánh dấu sẵn.

### Lệnh xác minh (lint, types, test, schema, seed, skills, pipeline, build: đạt/lỗi, trích lỗi ngắn)

Qua `node scripts/agents/verify.mjs`:

- **Đạt:** lint, types, test, schema, seed, skills, pipeline.
- **Build lỗi do sandbox:** Turbopack báo `binding to a port — Operation not permitted (os error 1)` khi xử lý instrumentation.
- **E2E:** chưa xác minh được; cần DB/app local ngoài sandbox.

### Chặn

### Ghi chú cho reviewer

- Xem song ngữ dùng bản đã lưu; nút nghe từ vựng dùng thời gian được CLI tính lại sau khi lưu.
- Ruling: cập nhật `RunHistory` và kiểu `RunningScript` ngay ở bước 5 — union mới gây lỗi types, cooking cho phép sửa tương thích — cái giá nếu sai là cần điều chỉnh lại phần hiển thị lượt chạy cũ.
- Không commit, push, đổi nhánh hoặc ghi `implement-report.md`; không sửa nội dung bài của người dùng.

## Kiểm tra UI

Bản build production :8051, flag pipeline + LLM fake, bài `ui-us03-demo`. Công cụ: Playwright (Chromium) chạy bằng script vì MCP Playwright không khởi động được (thiếu Chrome); ảnh ở `docs/work/E01-US03/screens/` (`captions|preview|audio-{375,768,1280}.png`, `captions-suatu-*`, `captions-dialog-*`, `captions-bilingual-*`, `preview-mode*-375.png`). Không bấm Lưu/Duyệt/xác nhận tạo lại.

| Màn hình | 375 | 768 | 1280 |
| --- | --- | --- | --- |
| /captions | đạt | đạt | đạt |
| /preview | đạt (nhẹ: xem dưới) | đạt | đạt |
| /audio | đạt | đạt | đạt |

Chi tiết đạt (cả 3 khổ): không tràn ngang (scrollWidth = viewport); mọi control (link, button, input, select, textarea, summary; checkbox tính theo label) cao/rộng ≥ 44 px; mọi control có tên truy cập; không lỗi/cảnh báo console, không request ≥ 400 hoặc thất bại. Thanh bước: Brief, Kịch bản (đã duyệt), Audio (đã duyệt), Chú thích (link, `aria-current`) đúng trên captions và audio. Khối chạy: Nhà cung cấp/Model/Effort, nút "Tạo lại chú thích", ô ghi đè ẩn (đúng: không có chỗ sửa tay ngoài từ nháp); hộp xác nhận "Tạo lại chú thích?" đúng chữ `confirmKeep`, Hủy đóng được. "Cần sửa tay (1)": nhãn "LLM đoán" (bg sun/60, chữ ink, 12px), ô IPA font-mono, checkbox "Đã kiểm". Câu: `lang="en"` 18px, IPA font-mono, textarea 16px nhãn "Bản dịch câu sN", `<details>` "Sửa từ" nhãn sr-only đúng ("Dạng yếu: Priya", "IPA của từ Um (s1)"); lưới Sửa từ 1/2/3 cột ở 375/768/1280. Từ vựng "6/10 mục (cần 6–10)": 375 một cột, 768/1280 năm cột (`1fr 1fr 1.5fr 6rem auto`); nút `aria-label` "Nghe “plan”", "Xóa “plan”". Focus ring 3px nhìn thấy. "Xem song ngữ" mở player ở chế độ Song ngữ, hiện "Bản dịch s1". Khối Duyệt: 3 checkbox đúng chữ, nút "Duyệt chú thích" cam. Nội dung 1280 giới hạn 992 px.

### Lệch

- Nhẹ: `/preview` mở mặc định ở "Phụ đề: Tiếng Anh", không thấy "Bản dịch s1" cho tới khi bấm nút "Phụ đề" (chuyển Song ngữ thì hiện đúng). Có thể đúng thiết kế (mode do người dùng chọn); ghi lại để đối chiếu với kỳ vọng "phụ đề song ngữ hiện bản dịch".
- Nhẹ: nút "Duyệt chú thích" trông kích hoạt dù còn 1 từ "Priya" cần sửa tay (xác nhận bằng DOM: nút không disabled; không bấm để thử, có thể server chặn).
- Không kiểm được (không tái tạo trong dữ liệu demo): ô "Ghi đè cả n chỗ", trạng thái khóa/stale/invalid/otherRun, đang lưu/lỗi lưu.

Số chỗ lệch: nặng 0, nhẹ 2.

## Codex · --review · 2026-11-08 15:23

### Các bước đã xong (số bước + file đã đổi)

Đã sửa phần liên quan bước 2, 4, 5, 7 trong 6 file:

- `annotations.py`, `annotation-state.ts`
- Trang `captions/page.tsx`
- `test_lesson_annotations.py`, `test_lesson_annotate_cli.py`, `annotation-state.test.ts`

### Lệnh xác minh (lint, types, test, schema, seed, skills, pipeline, build: đạt/lỗi, trích lỗi ngắn)

- `node scripts/agents/verify.mjs lint types test schema seed skills pipeline`: **tất cả đạt**.
- `timeout 90s node scripts/agents/verify.mjs build`: hết thời gian, mã `124`; **chưa xác minh được build**.
- E2E: chưa chạy trong sandbox.

### Chặn

### Ghi chú cho reviewer

- File hợp lệ nhưng transcript đổi số câu/từ được phân loại `stale`; file hỏng vẫn là `invalid`.
- Khi cấu trúc câu/từ lệch, trang chỉ hiện thông báo cũ, không dựng editor/player theo chỉ số.
- Không sửa các phát hiện minor/nit, không commit/push, không ghi `implement-report.md`.

### Đã sửa theo review (số phát hiện → thay đổi)

- **#1 →** sửa thứ tự kiểm tra cấu trúc/hash ở Python và TypeScript, giúp CLI giữ bản cũ để trộn sửa tay. Thêm test hồi quy xác nhận thêm từ/thêm câu vẫn giữ bản dịch và IPA tay của câu không đổi khi tạo lại.
