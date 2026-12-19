## E05-US05 · Nghe lại và so sánh bản ghi

Story: [E05-US05](https://github.com/votuandi/noidi/blob/story/e05-us05-nghe-lai-va-so-sanh-ban-ghi/docs/plan/stories/E05-US05.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e05-us05-nghe-lai-va-so-sanh-ban-ghi/docs/work/E05-US05/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e05-us05-nghe-lai-va-so-sanh-ban-ghi/docs/work/E05-US05/cooking.md)

### Tóm tắt

Thêm tính năng **So sánh** ngay trong kết quả từng câu shadowing (`RepeatSession`), cho phép người học nghe xen kẽ câu gốc và giọng của chính mình kèm hai dạng sóng trên – dưới đồng bộ tiến trình phát, đổi thứ tự (`Gốc → Bạn` ↔ `Bạn → Gốc`), bật lặp và bấm vào từng từ để nghe riêng từ đó ở cả hai bản. Ở phía server, lưu tự động **bản ghi đầu tiên** và **bản tốt nhất** của mỗi câu (mặc định giữ 30 ngày cho tới khi E07-US04 thêm cài đặt riêng tư), tự cắt tỉa bản tốt nhất cũ để giới hạn tối đa 2 file WAV/câu, và phục vụ qua URL ký ≤ 1 giờ. Admin ở trang xem trước bài vẫn dùng đầy đủ nút So sánh với bản ghi tạm trong phiên mà không lưu DB/storage.

### Tiêu chí chấp nhận

- [x] AC 1 — Phát lần lượt gốc → người học (nghỉ 250 ms), có nút đổi thứ tự (`Gốc → Bạn` / `Bạn → Gốc`), nút lặp và 2 hàng dạng sóng trên – dưới (`waveform.test.ts`, `compare.test.ts`, `compare-panel.test.tsx`, kiểm tra UI Playwright 375/768/1280 px).
- [x] AC 2 — Bấm vào từ phát đúng đoạn của từ ở cả hai bản bằng timestamp từ kết quả chấm + gói bài (`compare.test.ts`, `compare-panel.test.tsx`, xử lý gọn từ bỏ sót `omission` và từ thừa `insertion`).
- [x] AC 3 — Giữ bản ghi đầu tiên và bản tốt nhất của mỗi câu để so tiến bộ (mặc định 30 ngày qua `profile.recording_retention_days` và `speech_attempt.audio_expires_at`, bỏ qua lưu khi `retention = 0` hoặc admin preview) (`recordings.test.ts`, `speech-assess/route.test.ts`, `17_speech_recordings_retention.test.sql`).

### Cách kiểm thử

```bash
npm run db:start
npm run db:reset
NOIDI_SPEECH_FAKE=1 npm run dev
# 1. Đăng nhập, mở /lesson/standup-delay-b1/learn → bước Shadowing → Nghe – nhắc lại
# 2. Ghi và chấm 1 câu (để thử nhiều lần để thấy Bản đầu tiên / Bản tốt nhất) → bấm "So sánh"
# 3. Kiểm tra phát tuần tự Gốc → Bạn, đổi thứ tự, bật Lặp, bấm vào từng từ và bấm "Cả câu"
# 4. Mở /admin/lessons/standup-delay-b1/preview → Shadowing → ghi và bấm "So sánh" (không lưu DB/storage)
```

### Giao diện

- Màn hình `ComparePanel` gắn trong `RepeatSession` (`/lesson/standup-delay-b1/learn`) đã kiểm tra thực tế bằng Playwright ở 375×812, 768×1024 và 1280×800 px: đạt cả 3 viewport, không tràn ngang, 11/11 nút đạt vùng chạm ≥ 44×44 px, 0 lỗi console.

### Thay đổi dữ liệu / môi trường

- Migration: Có — `db/migrations/20261219213000_speech_recordings_retention.sql` (thêm `profile.recording_retention_days` mặc định 30, `speech_attempt.audio_expires_at` + constraint + partial index; đã chạy `npm run db:reset`, `npm run db:types` và `node scripts/agents/verify.mjs db` với 18/18 file pgTAP đạt).
- Biến môi trường mới: Không.

### Rủi ro và việc còn lại

- Giao diện cài đặt chọn thời hạn lưu (0/7/30/90 ngày) và cron xóa bản ghi quá hạn được thực hiện ở story E07-US04.

### Trước khi merge

- [ ] Đã xem link preview
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

- **Verdict:** `approved` (2 vòng; đã sửa toàn bộ 5 phát hiện Vòng 1: 1 major, 2 minor, 2 nit).
- [Review vòng 1](https://github.com/votuandi/noidi/pull/38#issuecomment-7868822768) · [Review vòng 2 (approved)](https://github.com/votuandi/noidi/pull/38#issuecomment-7868868628)
