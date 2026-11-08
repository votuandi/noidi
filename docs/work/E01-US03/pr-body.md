## E01-US03 · Chú thích ngôn ngữ và từ vựng (tab Chú thích)

Story: [E01-US03](https://github.com/votuandi/noidi/blob/story/e01-us03-chu-thich-ngon-ngu-va-tu-vung-tab-chu/docs/plan/stories/E01-US03.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e01-us03-chu-thich-ngon-ngu-va-tu-vung-tab-chu/docs/work/E01-US03/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e01-us03-chu-thich-ngon-ngu-va-tu-vung-tab-chu/docs/work/E01-US03/cooking.md)

### Tóm tắt

Thêm bước chú thích sau khi duyệt audio. `lesson annotate` dùng CMUdict (gói `cmudict`) để lấy IPA kèm trọng âm, tự tách từ ghép, đánh dấu dạng yếu và nối âm bằng luật. Mỗi lần chạy gọi LLM một lượt để dịch câu, viết nghĩa từ vựng theo ngữ cảnh và đoán IPA cho từ lạ. Từ LLM đoán được đưa vào mục "Cần sửa tay". Kết quả nằm ở `content/lessons/<slug>/annotations.json`, có cổng duyệt `annotate-approve` / `annotate_gate_or_exit` cho bước Bài test. Tab admin **Chú thích** cho sửa bản dịch, IPA, dạng yếu, nối âm và từ vựng (nghe được đoạn audio của từ), xem song ngữ bằng player người học, rồi duyệt. Chạy lại giữ nguyên chỗ đã sửa tay, trừ khi xác nhận ghi đè.

### Tiêu chí chấp nhận

- [x] Mỗi từ có IPA (CMUdict, từ ngoài từ điển nhờ LLM đoán) và trọng âm chính — `test_lesson_phonetics.py`, `test_lesson_annotations.py`
- [x] Đánh dấu nối âm (phụ âm cuối + nguyên âm đầu) và dạng yếu của từ chức năng — `test_lesson_phonetics.py`
- [x] Mỗi câu có bản dịch tiếng Việt — `test_lesson_annotations.py`, e2e
- [x] 6–10 mục từ vựng đủ term, IPA, nghĩa, `segmentId`, `startMs`/`endMs` — `test_lesson_annotations.py`, e2e
- [x] Từ không tra được IPA được liệt kê để sửa tay — e2e ("LLM đoán" → "Đã kiểm")
- [x] Chạy lại không ghi đè chỗ đã sửa tay, trừ khi xác nhận — `test_lesson_annotate_cli.py`, e2e
- [x] CLI `lesson annotate` chạy được; tab dùng chung cơ chế chạy nền, khóa và cổng — `test_lesson_annotate_cli.py`, `actions.test.ts`, `runs.test.ts`

### Cách kiểm thử

```bash
uv --directory pipeline sync
npm run check
# E2E (cần npm run db:start; app chạy với các cờ dưới)
NOIDI_ADMIN_PIPELINE=1 NOIDI_TTS_FAKE=1 NOIDI_LLM_FAKE=1 npx playwright test tests/e2e/e01-us03-annotate.spec.ts
# Tay: NOIDI_ADMIN_PIPELINE=1 npm run dev → /admin/lessons/<bài đã duyệt audio>/captions → Tạo chú thích
```

Đã chạy: `node scripts/agents/verify.mjs` đạt cả 8 bước, gồm build. E2E E01-US03 đạt trên bản build production; e2e hồi quy E01-US02, E01-US08, E01-US09, E03-US03, E03-US04 cũng đạt.

### Giao diện

Đã kiểm tab Chú thích, trang Xem trước và tab Audio ở 375/768/1280 px: không tràn ngang, vùng chạm ≥ 44 px, không lỗi console. Hai lệch nhẹ, đều đúng thiết kế:
- Trang preview mở theo chế độ phụ đề đã nhớ.
- Nút Duyệt không disabled; 3 checkbox `required` và server chặn khi còn vấn đề.

Chưa kiểm bằng mắt các trạng thái khóa/cũ/lỗi.

### Thay đổi dữ liệu / môi trường

- Migration: không
- Gói mới: `cmudict==1.1.3` (pipeline; giấy phép GPL-3.0, chỉ dùng trong CLI local)
- Biến môi trường mới: `NOIDI_LLM_FAKE` (chỉ đúng `1` mới bật LLM giả cho e2e), đã thêm vào `.env.example`

### Rủi ro và việc còn lại

- IPA theo giọng Mỹ cho mọi bài; vị trí dấu trọng âm theo luật onset gần đúng (admin sửa được).
- Bảng dạng yếu dùng luật đơn giản, nên "do", "can"… dùng như động từ chính vẫn bị đánh yếu; admin tắt được trong "Sửa từ".
- Chưa chạy với LLM thật trên bài thật.

### Trước khi merge

- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

**Approved** sau 2 vòng (story-reviewer). Vòng 1: 1 major (mất sửa tay khi transcript đổi số câu/từ) + 5 minor — đã sửa ở `f7c12cf`. Vòng 2: 0 blocker/major. Nit còn lại: `ForceBilingual` dùng microtask, nút Thử lại với ghi đè không qua hộp xác nhận. Chi tiết: [review.md](https://github.com/votuandi/noidi/blob/story/e01-us03-chu-thich-ngon-ngu-va-tu-vung-tab-chu/docs/work/E01-US03/review.md)

🤖 Generated with [Claude Code](https://claude.com/claude-code)
