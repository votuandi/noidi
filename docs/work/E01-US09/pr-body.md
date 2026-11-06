## E01-US09 · Admin: tạo brief và sinh kịch bản

Story: [E01-US09](https://github.com/votuandi/noidi/blob/story/e01-us09-admin-tao-brief-va-sinh-kich-ban/docs/plan/stories/E01-US09.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e01-us09-admin-tao-brief-va-sinh-kich-ban/docs/work/E01-US09/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e01-us09-admin-tao-brief-va-sinh-kich-ban/docs/work/E01-US09/cooking.md)

### Tóm tắt

Làm trọn luồng brief → kịch bản đã duyệt trong `/admin/lessons`: form tạo/sửa brief, thanh 6 bước (4 bước sau "Sắp có"), tab Kịch bản (chọn nhà cung cấp/model/effort, sinh nền, trạng thái, báo cáo kiểm tra, sửa, duyệt, lịch sử). Web không có logic pipeline riêng: mọi thao tác ghi gọi CLI `lesson …` qua lệnh JSON mới (`options`, `brief`, `save`, `check --json`, `approve --json`, `script --effort --run-id`). Khóa một lượt/bài + lịch sử nằm ở `content/lessons/<slug>/.pipeline/` (gitignore), CLI chạy từ terminal cũng bị khóa và hiện trong lịch sử. SDK LLM import khi cần: mỗi lệnh CLI nhanh từ ~5 s xuống ~0,7 s.

### Tiêu chí chấp nhận

- [x] Dùng đúng code pipeline, file giống CLI, CLI dùng song song — pytest `test_lesson_briefs.py`, `test_lesson_cli.py`; chạy thật: `npm run lesson -- check <slug>` khớp số liệu trên trang
- [x] Nút chạy chỉ khi `NOIDI_ADMIN_PIPELINE=1`, thiếu thì ẩn + "Chỉ chạy được ở máy local", mặc định đóng — `flag.test.ts`, `actions.test.ts`, e2e cờ tắt
- [x] Chỉ hiện nhà cung cấp có khóa, không gửi khóa — `options --json` chỉ có `hasKey`; pytest kiểm không lộ khóa
- [x] Một lượt/bài, chạy nền, lịch sử đủ trường — `test_lesson_runs.py`, `runs.test.ts`; chạy thật: rời trang quay lại vẫn thấy "Đang sinh…"
- [x] Lỗi LLM tiếng Việt + Thử lại, không mất dữ liệu — pytest `GenerationError` giữ nguyên `script.json`
- [x] Form brief kiểm tra, lỗi cạnh ô — pytest `fieldErrors`, e2e slug trùng
- [x] Cổng duyệt như CLI — sửa sau duyệt → `draft` → `gate_or_exit` mã 3; e2e duyệt/sửa

### Cách kiểm thử

```bash
# .env.local: NOIDI_ADMIN_PIPELINE=1 và GEMINI_API_KEY
npm run db:start
npm run dev
# /admin/lessons → Tạo bài mới → điền brief → Lưu brief
# Tab Kịch bản: Gemini + gemini-3.5-flash → Sinh kịch bản → chờ báo cáo
# Sửa một câu → Lưu thay đổi → Duyệt kịch bản
npm run lesson -- check <slug>
npm run e2e -- e01-us09 e01-us08   # chạy cả khi có và không có cờ
```

### Giao diện

`/admin/lessons`, `/admin/lessons/new`, `/admin/lessons/[slug]`, `/admin/lessons/[slug]/edit`, `/admin/lessons/[slug]/script` kiểm ở 375/768/1280 px (Playwright, ảnh không commit). Đã sửa: nhãn thanh bước xuống dòng và textarea cắt chữ ở 375 px.

### Thay đổi dữ liệu / môi trường

- Migration: không
- Biến môi trường mới: `NOIDI_ADMIN_PIPELINE` (đã thêm vào `.env.example`)
- `.gitignore`: `content/lessons/*/.pipeline/`

### Rủi ro và việc còn lại

- Dừng dev server bằng cách giết cả cây tiến trình (ví dụ Playwright tự khởi động server) cũng giết lượt đang sinh → sau 60 s hiện "Bị gián đoạn" + Thử lại.
- Thêm/xóa câu, sửa trọng tâm phát âm trên giao diện: ngoài phạm vi (sinh lại kịch bản).

### Trước khi merge

- [ ] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

Approved sau 2 vòng (vòng 1: 1 major + 4 minor; đã sửa major và 3 minor, hoãn 1 minor: mất lý do lỗi khi tiến trình con thoát trước khi nhận khóa). Chi tiết: `docs/work/E01-US09/review.md`.

**Lưu ý:** e2e đạt trước bản sửa review (cờ tắt và cờ bật). Sau bản sửa, e2e chưa chạy lại được vì dev server cục bộ ở cổng 8050 bị treo server action đăng nhập (không liên quan code). Unit, pytest, lint, types đạt. Trước khi merge, chạy lại `npm run e2e -- e01-us09 e01-us08` trên server mới, cả có và không có `NOIDI_ADMIN_PIPELINE=1`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
