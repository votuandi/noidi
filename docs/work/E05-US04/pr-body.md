## E05-US04 · Shadow không chữ và shadow cả đoạn

Story: [E05-US04](https://github.com/votuandi/noidi/blob/story/e05-us04-shadow-khong-chu-va-shadow-ca-doan/docs/plan/stories/E05-US04.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e05-us04-shadow-khong-chu-va-shadow-ca-doan/docs/work/E05-US04/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e05-us04-shadow-khong-chu-va-shadow-ca-doan/docs/work/E05-US04/cooking.md)

### Tóm tắt

Hoàn thiện 2 chế độ shadowing nâng cao cho người học:
- **Shadow không chữ (`shadow_blind`)**: ẩn transcript khi nói đồng thời, có nút **Nhìn trộm (3s)** hiện chữ đúng 3 giây rồi tự ẩn và ghi lại số lần nhìn trộm (`peekCount`) vào `speech_attempt.raw`. Mặc định khóa cho tới khi đạt ≥ 75 ở ít nhất 1 lần Shadow có chữ trong bài (kiểm tra cả UI lẫn server `403`), cho phép tắt điều kiện khóa tại `/settings`.
- **Shadow cả đoạn (`shadow_passage`)**: nói đuổi theo liền một mạch toàn bài ở tốc độ `1×`, lưu thành 1 bản ghi `speech_attempt` duy nhất (nâng giới hạn audio/text lên 180 s / 6 MB / 4.000 ký tự / timeout 30 s) và hiển thị điểm tổng so sánh trực tiếp với **lần đầu tiên** và **lần tốt nhất**.

### Tiêu chí chấp nhận

- [x] Chế độ không chữ chỉ mở khi đã có ít nhất một lần shadow có chữ đạt ngưỡng trong bài (tắt được trong cài đặt) — `db/tests/20_shadow_blind_gate.test.sql`, `src/app/api/speech-assess/route.test.ts`, `src/features/shadowing/components/shadowing-step.test.tsx`.
- [x] Số lần "nhìn trộm" được ghi lại — `src/features/shadowing/components/shadow-text-session.test.tsx`, `src/app/api/speech-assess/route.test.ts`.
- [x] Shadow cả bài lưu thành một bản ghi; điểm so sánh với lần đầu tiên và lần tốt nhất — `src/features/shadowing/passages.test.ts`, `src/app/api/speech-assess/route.test.ts`, `src/features/shadowing/components/shadow-full-session.test.tsx`.

### Cách kiểm thử

```bash
npm run db:reset
npm run db:check
node scripts/agents/verify.mjs
```

### Giao diện

- `/settings`: thêm thẻ **Luyện nói (Shadowing)** với công tắc bật/tắt khóa Shadow không chữ.
- `/lesson/[slug]/learn` (bước Shadowing): cập nhật thẻ chế độ `Shadow không chữ` & `Shadow cả đoạn`, thêm phiên ẩn chữ + nút Nhìn trộm (3s), và phiên Shadow cả đoạn 1× kèm thẻ so sánh Lần đầu / Tốt nhất.

### Thay đổi dữ liệu / môi trường

- Migration: có (`db/migrations/20261220110000_shadow_blind_gate.sql` — thêm `public.profile.shadow_blind_require_pass boolean not null default true`).
- Biến môi trường mới: không.

### Rủi ro và việc còn lại

- Bản ghi WAV 16 kHz mono cả bài > 2 phút có dung lượng lớn (~4–5.8 MB), đã nâng giới hạn lên 180 s / 6 MB và giữ bản ghi khi timeout để bấm Chấm lại.

### Trước khi merge

- [ ] Đã xem link preview
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` sau vòng 1 (0 blocker, 0 major; đã sửa luôn 3 mục minor). Xem chi tiết tại [review.md](https://github.com/votuandi/noidi/blob/story/e05-us04-shadow-khong-chu-va-shadow-ca-doan/docs/work/E05-US04/review.md).
