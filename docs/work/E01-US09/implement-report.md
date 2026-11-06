
## Codex · implement · 2026-11-06 17:47

### Các bước đã xong (số bước + file đã đổi)

Đã đánh dấu **9/9 bước** trong [cooking.md](D:/Workspace/Projects/noi-di/docs/work/E01-US09/cooking.md).

1. `providers.py`, `generator.py`, `workflow.py`, `cli.py`, `test_lesson_cli.py`: tách cấu hình, import SDK khi cần.
2. `runs.py`, `test_lesson_runs.py`: khóa, heartbeat, lịch sử.
3. `briefs.py`, `edits.py`, `cli.py` và các test tương ứng: lệnh JSON, kiểm brief, lưu kịch bản.
4. `src/features/admin/pipeline/{types,flag,run,runs}.ts` và `.test.ts`: module gọi CLI.
5. `actions.ts`, `actions.test.ts`: tạo/sửa brief, sinh/lưu/duyệt kịch bản.
6. `admin.ts`, `data.ts`, trang danh sách, trang `/new`, `brief-form.tsx`, `button-link.tsx`.
7. Trang `[slug]`, `/edit`, `lesson-steps.tsx`, `lesson-header.tsx`, `brief-view.tsx`.
8. Trang `/script`, `script-run-panel.tsx`, `run-poller.tsx`, `check-report.tsx`, `script-editor.tsx`, `approve-panel.tsx`, `run-history.tsx`, `data.ts`.
9. Hai file E2E US08/US09, `.env.example`, `.gitignore`, `architecture.md`.

Không cài gói, commit, push hay đổi nhánh.

### Lệnh xác minh

`node scripts/agents/verify.mjs`:

| Kiểm tra | Kết quả |
|---|---|
| lint | Đạt |
| types | Đạt |
| test | Đạt |
| schema | Đạt |
| seed | Đạt |
| skills | Đạt |
| pipeline | Đạt |
| build | Đạt |

Chưa xác minh được: E2E cần Supabase/Docker; lượt sinh Gemini thật và thời gian toàn luồng cần mạng. Chưa đo ngưỡng CLI nóng ≤ 1,5 giây.

### Chặn

### Ghi chú cho reviewer

- Ruling: Tạo `ButtonLink` trong nhóm component admin, dùng lại token nút — chưa có component cooking nhắc tới — thêm một wrapper cần duy trì.
- Ruling: DAL chuẩn hóa `role` tùy chọn và giữ `wpm`/`notes` cho form sửa — reader cũ yêu cầu `role`, bỏ hai trường còn lại — thêm lớp chiếu dữ liệu chỉ đọc cần duy trì.
- Đã kiểm tra tự động việc sinh lỗi giữ nguyên kịch bản cũ, khóa chặn thao tác ghi và sửa sau duyệt đưa kịch bản về Nháp.

## Claude Code · xác minh · 2026-11-06

- `node scripts/agents/verify.mjs`: lint, types, test, schema, seed, skills, pipeline, build đều đạt.
- E2E `e01-us08` + `e01-us09`: cờ tắt 5 đạt / 1 bỏ qua; `NOIDI_ADMIN_PIPELINE=1` 5 đạt / 1 bỏ qua (đúng thiết kế: mỗi chế độ bỏ qua test của chế độ kia).
- Ngưỡng: `uv --directory pipeline run lesson options --json` chạy nóng 724–751 ms (≤ 1,5 s, trước khi đổi ~5 s).
- Chạy thật Gemini `gemini-3.5-flash` qua giao diện: "Đang sinh…" hiện sau 2,4 s; rời trang quay lại vẫn thấy trạng thái; từ bấm Lưu brief đến có kịch bản 34–57 s; 0 lỗi, 0 cảnh báo; `runs.jsonl` ghi đủ trường; `npm run lesson -- check <slug>` ra cùng số liệu với trang (175 từ, 78,6 giây). Console trình duyệt không có lỗi.
- Spawn tách rời trên Windows: tiến trình con vẫn chạy và ghi kết quả sau khi tiến trình cha Node thoát. Lưu ý: dừng dev server bằng cách giết cả cây tiến trình (Playwright tự khởi động server) cũng giết lượt đang chạy → khóa hết heartbeat → hiện "Bị gián đoạn" + Thử lại, đúng thiết kế.
- Sửa của điều phối viên: khối Kịch bản khi cờ bật hiện "Chưa có kịch bản. Chọn nhà cung cấp rồi bấm Sinh kịch bản." thay vì gợi ý lệnh CLI; thanh bước thêm `whitespace-nowrap` + `shrink-0` cho `li` (375 px bị xuống dòng); textarea lời thoại `field-sizing-content` (375 px bị cắt chữ).
- Chấp nhận các Ruling của Codex (`ButtonLink` admin dùng `next/link`; DAL giữ `wpm`/`notes`).

### Kiểm tra UI

Playwright MCP không kết nối được trong phiên này → chụp bằng script Playwright tạm (đã xóa), ảnh ở `screens/`.

| Màn hình | 375 | 768 | 1280 |
| --- | --- | --- | --- |
| `/admin/lessons` | đạt | đạt | đạt |
| `/admin/lessons/new` | đạt | đạt | đạt |
| `/admin/lessons/[slug]` (Brief) | đạt | đạt | đạt |
| `/admin/lessons/[slug]/script` đang chạy | đạt | đạt | đạt |
| `/admin/lessons/[slug]/script` có kịch bản | đạt sau sửa | đạt | đạt |
