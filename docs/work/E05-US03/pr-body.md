## E05-US03 · Shadow có chữ, đồng thời

Story: [E05-US03](https://github.com/votuandi/noidi/blob/story/e05-us03-shadow-co-chu-dong-thoi/docs/plan/stories/E05-US03.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e05-us03-shadow-co-chu-dong-thoi/docs/work/E05-US03/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e05-us03-shadow-co-chu-dong-thoi/docs/work/E05-US03/cooking.md)

### Tóm tắt

Bổ sung chế độ **Shadow có chữ** (nói đồng thời theo audio với chữ chạy sáng từng từ) cho người học và trang xem trước admin. Bài học được tự động chia thành các đoạn 15–30 giây theo ranh giới câu, cho phép admin xem và dịch chuyển ranh giới theo câu ở màn hình **Xem đoạn shadow** (`/admin/lessons/[slug]/shadow-passages`). Bản ghi liên tục cả đoạn được gửi chấm phát âm ở `POST /api/speech-assess` (`mode = "shadow_text"`, giới hạn 45 giây / 1.200 ký tự) và tách hiển thị điểm chi tiết theo từng câu, kèm gợi ý tăng tốc độ `0.75× → 0.9× → 1×` sau mỗi lần đạt ≥ 75 điểm.

### Tiêu chí chấp nhận

- [x] Bài được chia thành đoạn 15–30 giây theo ranh giới câu; admin chỉnh được ranh giới theo câu — `src/features/shadowing/passages.test.ts`, `src/app/admin/lessons/[slug]/shadow-passages/actions.test.ts`, `src/features/admin/components/shadow-passages-editor.test.tsx`, `pipeline/tests/test_lesson_package.py`
- [x] Ghi âm liên tục cả đoạn, gửi chấm với văn bản tham chiếu của đoạn; hiển thị kết quả theo từng câu — `src/app/api/speech-assess/route.test.ts`, `src/features/shadowing/passages.test.ts`, `src/features/shadowing/components/shadow-text-session.test.tsx`
- [x] Không cho bắt đầu khi kiểm tra ở E05-US01 báo "Đang dùng loa" — `src/features/shadowing/components/shadowing-step.tsx`, `src/features/shadowing/components/shadow-text-session.test.tsx`
- [x] Có thể tăng dần tốc độ sau mỗi lần đạt ngưỡng: 0.75× → 0.9× → 1× — `src/features/shadowing/passages.test.ts`, `src/features/shadowing/components/shadow-text-session.test.tsx`

### Cách kiểm thử

```bash
npm run dev
# 1. Admin: mở /admin/lessons/system/<slug> → bấm "Xem đoạn shadow" → kiểm tra danh sách đoạn 15–30s, kéo/bấm dịch ranh giới sang câu bên cạnh và lưu.
# 2. Người học: mở /lesson/<slug>/learn → bước Shadowing → kiểm tra micro (đeo tai nghe) → chọn "Shadow có chữ" → chọn 0.75× → đếm ngược 3s → nói theo đoạn → xem điểm tổng (Trôi chảy, Ngữ điệu) và điểm từng câu → đạt ≥ 75 bấm tăng lên 0.9× rồi 1×.
# 3. Thử khi kiểm tra micro báo "Đang dùng loa": chế độ "Shadow có chữ" bị khóa.
```

### Giao diện

Đã kiểm tra bằng Playwright trên 3 khổ `375 px`, `768 px`, `1280 px` cho cả phía Admin (`/admin/lessons/system/repeat-on-call-b1`, `/admin/lessons/repeat-on-call-b1/shadow-passages?source=db`) và phía Người học (`/admin/lessons/repeat-on-call-b1/preview?source=db` → Shadow có chữ, `/lesson/repeat-on-call-b1/learn`): 0 lỗi tràn ngang, 0 vùng chạm < 44 px, 0 lỗi console, 0 chỗ lệch spec.

### Thay đổi dữ liệu / môi trường

- Migration: Không (dùng lại `public.speech_attempt` với `mode = 'shadow_text'` và RPC `public.save_lesson_content`).
- Schema gói bài: Thêm trường tùy chọn `shadowPassages` (`SegmentId[][]`) vào `packages/lesson-schema/lesson.schema.json` và sinh lại `lesson.generated.ts`.
- Biến môi trường mới: Không.

### Rủi ro và việc còn lại

- Bản ghi đoạn 30 s ở tốc độ 0.75× kéo dài tới ~40 s; đã nâng giới hạn `maxSeconds = 45` và timeout 15 s riêng cho `mode = "shadow_text"`, đồng thời giữ WAV trên trình duyệt để bấm **Chấm lại** nếu timeout.
- Chế độ Shadow không chữ và Shadow cả bài thuộc story tiếp theo (`E05-US04`).

### Trước khi merge

- [ ] Đã xem link preview
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` sau 2 vòng (`story-reviewer`, 6/6 phát hiện vòng 1 đã sửa và xác minh). Chi tiết trong [review.md](https://github.com/votuandi/noidi/blob/story/e05-us03-shadow-co-chu-dong-thoi/docs/work/E05-US03/review.md).
