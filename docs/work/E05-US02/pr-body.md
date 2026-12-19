## E05-US02 · Nghe – nhắc lại từng câu

Story: [E05-US02](https://github.com/votuandi/noidi/blob/story/e05-us02-nghe-nhac-lai-tung-cau/docs/plan/stories/E05-US02.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e05-us02-nghe-nhac-lai-tung-cau/docs/work/E05-US02/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e05-us02-nghe-nhac-lai-tung-cau/docs/work/E05-US02/cooking.md)

### Tóm tắt

Triển khai chế độ **Nghe – nhắc lại** (`repeat`) trong bước Shadowing cho cả người học và trang xem trước admin. Luồng rảnh tay mặc định bật: phát câu mẫu → phát tín hiệu "đến lượt bạn" → tự ghi âm với VAD trên trình duyệt (dừng sau 0.8 s im lặng hoặc 2× thời lượng câu) → cắt khoảng lặng hai đầu → chấm phát âm qua `/api/speech-assess` (lưu `speech_attempt` ở server khi người học làm, không lưu khi admin xem trước) → hiện điểm & màu từng từ kèm biểu tượng/nhãn → tự sang câu tiếp sau 2 s nếu đạt ≥ 75. Bổ sung khả năng đổi thứ tự câu shadowing trọng tâm trong tab **Bài test** của Admin (schema tùy chọn `tests.shadow` + pipeline + UI Lên/Xuống) và tách cụm ý tự động cho câu trên 12 từ.

### Tiêu chí chấp nhận

- [x] Luồng rảnh tay mặc định bật; tắt được để bấm ghi/dừng thủ công — `src/features/shadowing/components/repeat-session.tsx`, kiểm tra UI Playwright (`aria-pressed` true → false, hiện nút "Bấm để nói").
- [x] Phát hiện giọng nói (VAD) chạy trên trình duyệt; cắt khoảng lặng hai đầu trước khi gửi chấm — `src/features/shadowing/vad.ts`, `vad-recorder.ts`, unit test `vad.test.ts`.
- [x] Câu dài trên 12 từ được chia thành cụm ý, luyện từng cụm rồi cả câu — `src/features/shadowing/chunks.ts`, unit test `chunks.test.ts`.
- [x] Mỗi câu thử tối đa 5 lần mỗi phiên; lưu mọi `speech_attempt` — đếm giới hạn 5 lần trong `RepeatSession`, lưu ở server trong `POST /api/speech-assess` khi `persist=1` (`route.test.ts`, `client.test.ts`); preview admin gửi `persist=0` nên chấm thật & tính quota nhưng không lưu `speech_attempt`.
- [x] Có nút nghe lại câu gốc ở tốc độ 0.75× trước khi nói — nút **Nghe 0.75×** dùng `useClipPlayer` (`playbackRate: 0.75`, `preservesPitch = true`).
- [x] Câu nghe sót & câu trọng tâm theo thứ tự admin đứng đầu — `queue.ts` (`queue.test.ts`), `TestsEditor` (`ShadowSection` Lên/Xuống), `tests_workflow.py` + `package.py` (`test_lesson_tests_workflow.py`, `test_lesson_package.py`), `lesson.schema.json`.

### Cách kiểm thử

```bash
NOIDI_SPEECH_FAKE=1 npm run dev
# 1. Mở /lesson/standup-delay-b1/learn → tab Shadowing → bấm "Bắt đầu luyện" ở thẻ Nghe – nhắc lại.
# 2. Thử luồng rảnh tay, tắt sang Thủ công, bấm Nghe lại và Nghe 0.75×.
# 3. Mở /admin/lessons/<slug>/tests → đổi thứ tự câu shadowing → Lưu → mở /admin/lessons/<slug>/preview xác nhận thứ tự đổi theo và không lưu speech_attempt.
```

### Giao diện

Đã kiểm tra bằng Playwright tại `/lesson/standup-delay-b1/learn` (bước Shadowing → `RepeatSession`) ở 3 kích thước 375×812, 768×1024, 1280×800 px: không tràn ngang, vùng chạm ≥ 44 px, 0 lỗi JS/React phía client. Xem chi tiết tại mục `## Kiểm tra UI` trong `docs/work/E05-US02/implement-report.md`.

### Thay đổi dữ liệu / môi trường

- Migration: không (tái sử dụng bảng `public.speech_attempt` đã có; thêm trường tùy chọn `tests.shadow` vào `packages/lesson-schema/lesson.schema.json` tương thích ngược).
- Biến môi trường mới: không.

### Rủi ro và việc còn lại

- Các chế độ nói đồng thời (`Shadow có chữ`, `Shadow không chữ`, `Shadow cả đoạn`) và lưu bản ghi WAV để nghe so sánh thuộc các story tiếp theo (`E05-US03`, `E05-US04`, `E05-US05`).

### Trước khi merge

- [ ] Đã xem link preview
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` sau 2 vòng review độc lập (đóng trọn 8/8 phát hiện vòng 1). Xem chi tiết tại `docs/work/E05-US02/review.md`.
