## E01-US02 · Tạo audio và timestamp từng từ (tab Audio)

Story: [E01-US02](https://github.com/votuandi/noidi/blob/story/e01-us02-tao-audio-va-timestamp-tung-tu-tab/docs/plan/stories/E01-US02.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e01-us02-tao-audio-va-timestamp-tung-tu-tab/docs/work/E01-US02/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e01-us02-tao-audio-va-timestamp-tung-tu-tab/docs/work/E01-US02/cooking.md)

### Tóm tắt

Pipeline tạo audio cho bài có kịch bản đã duyệt: adapter TTS (Azure Speech + nhà cung cấp giả cho test), mỗi người nói một giọng từ danh mục 5 vùng, timestamp từng từ lấy từ word boundary rồi ghép câu và cộng dồn theo mẫu, chuẩn hóa −16 LUFS bằng ffmpeg, xuất `audio.wav` (gitignore) + `audio.m4a` + `transcript.json`. Lệnh mới `lesson voices | audio | voice-preview | audio-approve`, khóa/lịch sử dùng chung với `kind: "audio"`, cổng `audio_gate_or_exit` cho bước sau. Admin có tab **Audio**: chọn giọng, nghe thử, khoảng nghỉ, tốc độ, chạy nền, trình phát, báo cáo, duyệt audio, lịch sử; file phát qua route chỉ admin có hỗ trợ Range.

### Tiêu chí chấp nhận

- [x] Mỗi người nói một giọng; có Mỹ, Anh, Úc, Ấn Độ, Singapore — `voices.yaml`, `test_lesson_tts.py`; form brief thêm `en-SG`
- [x] Timestamp từ word boundary, ghép câu cộng dồn đúng — `test_lesson_audio.py`; test tích hợp dò khởi âm trên m4a, lệch < 100 ms
- [x] Khoảng nghỉ giữa lượt nói cấu hình được (mặc định 400 ms) — pytest + `actions.test.ts`
- [x] −16 LUFS; WAV gốc + M4A — `test_lesson_audio_ffmpeg.py` (CI cài ffmpeg, `NOIDI_REQUIRE_FFMPEG=1`)
- [x] wpm vào metadata, cảnh báo lệch khung CEFR — pytest
- [x] Adapter TTS đổi được; Azure F0 miễn phí — `TTS_PROVIDERS`, `--provider` / `NOIDI_TTS_PROVIDER`
- [x] Cùng cơ chế chạy nền, lịch sử, cổng local, cổng duyệt như tab Kịch bản — `test_lesson_runs.py`, `test_lesson_audio_cli.py`, `runs.test.ts`, `actions.test.ts`

### Cách kiểm thử

```bash
node scripts/agents/verify.mjs          # lint, types, test, schema, seed, skills, pipeline, build — đạt
# e2e (cần Supabase local): NOIDI_ADMIN_PIPELINE=1 NOIDI_TTS_FAKE=1 rồi node scripts/agents/verify.mjs e2e
# Azure thật: thêm AZURE_SPEECH_KEY + AZURE_SPEECH_REGION, duyệt kịch bản, rồi
uv --directory pipeline run lesson audio clarify-requirement-b1
```

### Giao diện

Tab `/admin/lessons/[slug]/audio`. **Chưa kiểm** bằng e2e/ui-verifier ở 375/768/1280 px (bỏ qua trong phiên này).

### Thay đổi dữ liệu / môi trường

- Migration: không (dữ liệu ở file `content/lessons/<slug>/audio/`)
- Thư viện mới: `azure-cognitiveservices-speech==1.53.0` (pipeline)
- Biến môi trường mới: `NOIDI_TTS_PROVIDER`, `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `NOIDI_TTS_FAKE` (đã thêm vào `.env.example`)

### Rủi ro và việc còn lại

- Chưa chạy Azure thật (chưa có khóa): tên giọng trong `voices.yaml` và text của boundary chưa kiểm.
- e2e `tests/e2e/e01-us02-audio.spec.ts` và kiểm UI chưa chạy.

### Trước khi merge

- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` sau 2 vòng (story-reviewer, opus). Vòng 1: 1 blocker (import alias làm hỏng test route), 1 major (e2e ẩn danh gặp 307 của proxy), 5 minor, 1 nit — đã sửa blocker, major và 4 minor; hoãn #6 (làm chặt `test_align`) và #8 (chuỗi UI viết cứng). Vòng 2: không phát hiện mới. Chi tiết: `docs/work/E01-US02/review.md`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
