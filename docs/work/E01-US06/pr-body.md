## E01-US06 · Nhập bài từ audio thu thật

Story: [E01-US06](https://github.com/votuandi/noidi/blob/story/e01-us06-nhap-bai-tu-audio-thu-that/docs/plan/stories/E01-US06.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e01-us06-nhap-bai-tu-audio-thu-that/docs/work/E01-US06/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e01-us06-nhap-bai-tu-audio-thu-that/docs/work/E01-US06/cooking.md)

### Tóm tắt

Bổ sung luồng nhập bài học từ bản thu âm tiếng Anh thật (WAV 48 kHz) ngay tại `/admin/lessons/new` và CLI `lesson import`. Pipeline Python khử ồn và chuẩn hóa âm lượng bằng `ffmpeg`, căn thời gian/chuyển chữ bằng WhisperX (cài dạng optional extra `whisperx`, kèm `FakeAligner` fail-closed cho test/CI), quản lý file đồng ý người nói cục bộ (gitignore, kiểm tra `sha256` trước khi đóng gói/đưa lên), và xuất gói bài chuẩn JSON Schema với `source: "original-recorded"`, `license: "consent"`. Phía Admin có trình sửa Transcript tô vàng từ độ tin cậy thấp (`< 70%`) hỗ trợ thêm/bớt từ; phía Người học thẻ bài trong `/library` hiển thị nhãn **"Giọng thật"** kèm icon `Mic`.

### Tiêu chí chấp nhận

- [x] Có script thì căn theo script; không có thì dùng transcript tự động để sửa — `pipeline/tests/test_import.py` (`test_import_with_script`, `test_import_free_speech`).
- [x] Báo cáo các từ có độ tin cậy thấp để kiểm tra lại — `transcript.json` lưu `c`, `lowConfidenceThreshold: 0.7`, `lowConfidenceCount`; CLI in báo cáo; tab Audio tô vàng kèm icon + bộ đếm + kiểm tra Playwright.
- [x] Bắt buộc đính kèm file đồng ý của người nói trước khi xuất bản — `POST /api/admin/lessons/import` trả 400 nếu thiếu; `package.py` chặn khi thiếu/sai `sha256`; tab Đưa lên chặn nút Đưa lên.
- [x] Gói bài sinh ra giống hệt định dạng bài TTS; `source` ghi rõ là bản thu thật — `test_import.py` chạy chuỗi `import → approve → annotate → tests → package → validate_lesson` ra `source: "original-recorded"`, `license: "consent"`; `lesson-card.test.tsx` kiểm nhãn `"Giọng thật"`.
- [x] CLI `lesson import audio.wav [--script script.json]` vẫn chạy được — `pipeline/tests/test_import.py` kiểm `CliRunner` cho cả 2 nhánh.

### Cách kiểm thử

```bash
node scripts/agents/verify.mjs
# Chạy thử trên web local (dùng bộ căn giả lập offline):
# NOIDI_ADMIN_PIPELINE=1 NOIDI_ASR_FAKE=1 npm run dev
# Mở /admin/lessons/new -> tab "Từ bản thu thật" -> tải file WAV + PDF đồng ý -> bấm "Căn thời gian"
# Kiểm tra từ tô vàng ở /admin/lessons/<slug>/audio, sửa từ, lưu, kiểm tra tab Đưa lên và thẻ Thư viện
```

### Giao diện

Đã kiểm tra bằng Playwright ở 3 kích thước **375 / 768 / 1280 px** (0 lỗi console, 0 lỗi tràn ngang):
- `/admin/lessons/new` (tab "Từ bản thu thật"): ĐẠT 3/3.
- `/admin/lessons/<slug>/audio` (tô vàng từ `< 70%`, icon + nhãn a11y, sửa từ & lưu, thẻ đồng ý): ĐẠT 3/3.
- `/admin/lessons/<slug>/publish` (dòng kiểm tra "Có file đồng ý của người nói"): ĐẠT 3/3.
- `/library` (hiển thị nhãn "Giọng thật" cho `original-recorded`, ẩn với TTS): ĐẠT 3/3.

### Thay đổi dữ liệu / môi trường

- Migration: Không có (`public.lesson.source` và `license` đã hỗ trợ `'original-recorded'` và `'consent'`).
- Biến môi trường mới (đã thêm vào `.env.example`): `NOIDI_ASR_FAKE`, `NOIDI_WHISPERX_MODEL`, `NOIDI_WHISPERX_DEVICE`.
- Optional Python extra trong `pipeline/pyproject.toml`: `uv --directory pipeline sync --extra whisperx` (chỉ cài ở máy local khi cần chạy WhisperX thật).

### Rủi ro và việc còn lại

- Máy local cần chạy `uv --directory pipeline sync --extra whisperx` nếu muốn chạy WhisperX thật trên GPU/CPU; nếu chưa cài, CLI sẽ báo hướng dẫn rõ ràng bằng tiếng Việt.
- File đồng ý của người nói được lưu cục bộ trong `content/lessons/<slug>/consent/` (đã thêm vào `.gitignore` để không lộ PII lên git).

### Trước khi merge

- [ ] Đã xem link preview
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` (vòng 1, reviewer: `antigravity`, 0 blocker · 0 major · 4 minor + 1 nit đã xử lý xong). Chi tiết: [review.md](https://github.com/votuandi/noidi/blob/story/e01-us06-nhap-bai-tu-audio-thu-that/docs/work/E01-US06/review.md).
