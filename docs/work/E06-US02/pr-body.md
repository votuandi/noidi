## E06-US02 · Hiển thị lỗi theo từ và âm

Story: [E06-US02](https://github.com/votuandi/noidi/blob/story/e06-us02-hien-thi-loi-theo-tu-va-am/docs/plan/stories/E06-US02.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e06-us02-hien-thi-loi-theo-tu-va-am/docs/work/E06-US02/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e06-us02-hien-thi-loi-theo-tu-va-am/docs/work/E06-US02/cooking.md)

### Tóm tắt

Bổ sung màn hình phản hồi phát âm theo từng từ và âm vị (`PronunciationFeedback`) cho bước Shadowing (`RepeatSession`) và trang dev `/dev/scoring`: hiển thị điểm tổng cỡ lớn kèm chênh lệch so với lần thử trước của cùng câu, dòng từ bấm được theo 3 màu (tốt / cần chỉnh / sai), từ bỏ sót gạch chân đứt, từ thừa hiện mờ và luôn kèm biểu tượng/nhãn cho người mù màu. Chạm vào từ mở thẻ chi tiết IPA chuẩn, từng âm vị kèm đánh dấu âm bị chấm thấp, nút nghe từ gốc và từ của mình; bên dưới chỉ nêu tối đa 2 lỗi ưu tiên theo thứ tự thiếu từ → thiếu âm cuối → sai âm → trọng âm. Phía Admin, phần **Chấm phát âm** trên `/admin/settings/ai` cho cấu hình ngưỡng màu theo trình độ (Mặc định 80/60; A2 70/50; B1 80/60; B2 80/60).

### Tiêu chí chấp nhận

- [x] Ba màu: tốt, cần chỉnh, sai; từ bị bỏ sót gạch chân đứt, từ thừa hiện mờ — `src/features/scoring/feedback.test.ts`, `src/features/scoring/components/pronunciation-feedback.test.tsx`, Playwright UI 375/768/1280 px
- [x] Ngưỡng màu theo trình độ, cấu hình được trong admin (mặc định 80 và 60; A2 dùng 70 và 50) — `db/migrations/20261219193000_speech_color_thresholds.sql`, `db/tests/16_speech_scoring.test.sql` (24/24 pgTAP), `src/lib/scoring/thresholds.test.ts`, `src/app/admin/settings/ai/actions.test.ts`, Playwright UI
- [x] Không chỉ dựa vào màu: có biểu tượng hoặc nhãn cho người mù màu — icon `lucide-react` riêng biệt + nhãn chữ/`.sr-only` trên mọi trạng thái từ và âm vị (`pronunciation-feedback.test.tsx` + kiểm tra a11y Playwright)
- [x] Mỗi câu chỉ nêu tối đa 2 lỗi ưu tiên, theo thứ tự: thiếu từ → thiếu âm cuối → sai âm → trọng âm — `selectPriorityErrors()` trong `src/features/scoring/feedback.ts` & `feedback.test.ts`
- [x] Hiện chênh lệch so với lần thử trước của cùng câu (ví dụ +12) — `formatScoreDelta()`, khởi tạo từ `speech_attempt` gần nhất trong `getLearnLesson()` và cập nhật trong `RepeatSession` / `/dev/scoring` (`feedback.test.ts`, `repeat-session.test.tsx`, Playwright UI)

### Cách kiểm thử

```bash
npm run db:reset && npm run db:check
npm run check && npm run build
NOIDI_SPEECH_FAKE=1 npm run dev
# 1) Đăng nhập admin, mở /admin/settings/ai -> phần Chấm phát âm -> đổi ngưỡng A2 (ví dụ 68/48) -> lưu & tải lại trang.
# 2) Mở /dev/scoring (hoặc bước Shadowing của bài học), chọn trình độ A2, ghi và chấm câu 2 lần -> kiểm màu đổi theo ngưỡng A2, badge +12 so với lần trước, chạm từ xem IPA/âm vị/nghe từ gốc & từ của mình, tối đa 2 lỗi ưu tiên.
```

### Giao diện

Đã kiểm tra Playwright trên 3 khổ **375 / 768 / 1280 px** cho `/admin/settings/ai` và `/dev/scoring` (chi tiết trong `docs/work/E06-US02/implement-report.md` mục **Kiểm tra UI**): **0 chỗ lệch** (0 cao · 0 trung bình · 0 thấp), không lỗi console/network, không tràn ngang, vùng chạm ≥ 44 px.

### Thay đổi dữ liệu / môi trường

- Migration: có — `db/migrations/20261219193000_speech_color_thresholds.sql` (hàm `public.is_valid_speech_color_thresholds` + cột `speech_color_thresholds jsonb` trên `public.ai_setting`). Đã chạy `npm run db:reset && npm run db:types` và `node scripts/agents/verify.mjs db` (17/17 file pgTAP đạt).
- Biến môi trường mới: không.

### Rủi ro và việc còn lại

- Bản phát hành `next` hiện tại trong repo có thông báo `SecurityFatalError` một lần khi chạy `next build` khuyến nghị nâng cấp bản vá bảo mật của Next.js (không phải lỗi của story này; không đổi gói ngoài `cooking.md`).

### Trước khi merge

- [ ] Đã xem link preview
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` (vòng 1 — 0 blocker, 0 major; đã sửa cả 3 minor, hoãn 1 nit nhỏ về tách hằng số server/client). Chi tiết: [review.md](https://github.com/votuandi/noidi/blob/story/e06-us02-hien-thi-loi-theo-tu-va-am/docs/work/E06-US02/review.md).
