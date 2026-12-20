## E06-US03 · Mẹo sửa lỗi bằng tiếng Việt

Story: [E06-US03](https://github.com/votuandi/noidi/blob/story/e06-us03-meo-sua-loi-bang-tieng-viet/docs/plan/stories/E06-US03.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e06-us03-meo-sua-loi-bang-tieng-viet/docs/work/E06-US03/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e06-us03-meo-sua-loi-bang-tieng-viet/docs/work/E06-US03/cooking.md)

### Tóm tắt

Tích hợp ánh xạ kết quả chấm phát âm sang bộ luật lỗi phát âm tiếng Việt **Đã duyệt** (`/admin/error-rules`) ngay trong `POST /api/speech-assess`, trả về tối đa 2 thẻ lỗi ưu tiên kèm URL audio hợp lệ và ghi log ẩn danh vào `vn_error_rule_match_log` (không ghi `user_id`, không ghi khi chấm câu luyện ngắn `purpose=drill`). Phía người học (`PronunciationFeedback`, `RepeatSession`, `/dev/scoring`) hiển thị thẻ **"Lỗi: thiếu âm cuối /s/ trong *works*"**, bấm mở để đọc giải thích ngắn (≤ 2 câu), xem cách đặt lưỡi/môi, nghe cặp từ tối thiểu, luyện 3 câu ngắn có ghi âm WAV và chấm điểm tại chỗ, rồi quay lại thử lại câu ban đầu. Bổ sung script `npm run db:seed:error-rules:audio` sinh audio `.mp3` cho 22 luật seed.

### Tiêu chí chấp nhận

- [x] AC 1 — Có 22 luật **đã duyệt** phủ đủ nhóm âm cuối (`/s,z,t,d,k,v,l/`), cụm phụ âm, `/θ,ð/`, `/ʃ–s/`, `/ʒ,dʒ,tʃ/`, `/ɹ–l/`, nguyên âm dài–ngắn, trọng âm từ (`src/lib/scoring/error-rules-seed.test.ts` 4/4 xanh).
- [x] AC 2 — Mỗi luật có đủ tên lỗi, giải thích ≤ 2 câu, mẹo khẩu hình, cặp từ tối thiểu và 3 câu luyện có audio (`db:seed:error-rules:audio` đã sinh 154 tệp audio cho 22/22 luật; `error-rule-tips.test.tsx` 6/6 xanh).
- [x] AC 3 — Kết quả chấm ánh xạ sang luật theo âm vị và vị trí đầu/giữa/cuối từ trong `POST /api/speech-assess` (`error-rules-server.test.ts` 7/7, `route.test.ts` 17/17, E2E `e06-us03-error-tips.spec.ts` xanh).
- [x] AC 4 — Không khớp luật nào thì `matchedErrorRules` rỗng và giao diện chỉ hiện thông tin từ/âm vị, không bịa giải thích (`route.test.ts`, `pronunciation-feedback.test.tsx` 5/5 xanh).
- [x] AC 5 — Truy vấn lọc tường minh `where status = 'approved'` (kể cả khi admin test); sửa nội dung luật ở `/admin/error-rules` có hiệu lực ngay ở lần chấm kế tiếp và tăng `matches_7d` (E2E `e06-us03-error-tips.spec.ts` xanh).

### Cách kiểm thử

```bash
npm run db:start
npm run db:migrate
npm run db:seed
NOIDI_TTS_FAKE=1 npm run db:seed:error-rules:audio
NOIDI_SPEECH_FAKE=1 NOIDI_TTS_FAKE=1 npx playwright test tests/e2e/e06-us03-error-tips.spec.ts
```

Kiểm tra tay trên `/dev/scoring` hoặc `/lesson/<slug>/learn` (bước Shadowing): đọc câu có `"works"` và cố bỏ `/s/` → thấy thẻ `Lỗi: thiếu âm cuối /s/ trong works` → mở thẻ đọc giải thích, xem mẹo khẩu hình, nghe cặp từ tối thiểu `work – works`, ghi âm & chấm 3 câu luyện ngắn trong thẻ → vào `/admin/error-rules` sửa giải thích của luật → quay lại chấm lại để thấy nội dung mới.

### Giao diện

Đã kiểm tra bằng Playwright trên `/dev/scoring` (cả trạng thái đóng/mở thẻ, phím `Escape`, cặp từ tối thiểu, 3 câu luyện ngắn) tại 3 kích thước `375×812`, `768×1024`, `1280×800`: không tràn ngang (`scrollWidth === innerWidth`), 21/21 nút trong `ErrorRuleTips` đạt vùng chạm ≥ 44×44 px, 0 lỗi console / 0 cảnh báo.

### Thay đổi dữ liệu / môi trường

- Migration: không (dùng lại `vn_error_rule` và `vn_error_rule_match_log` từ E06-US05).
- Biến môi trường mới: không.

### Rủi ro và việc còn lại

- Khi triển khai staging/production cần chạy một lần `npm run db:seed:error-rules` và `npm run db:seed:error-rules:audio` (với `AZURE_SPEECH_KEY` / `AZURE_SPEECH_REGION`) nếu các luật chưa có audio mẫu; trường hợp chưa có audio, UI vẫn hiển thị gọn nhãn `"Chưa có audio mẫu"`.
- Next.js CLI 16.4.3 hiển thị cảnh báo khuyến nghị nâng cấp bảo mật (`next upgrade --agent=security`), để riêng ngoài phạm vi story này.

### Trước khi merge

- [ ] Đã xem link preview
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`verdict: approved` sau 2 vòng review độc lập (vòng 1 phát hiện 2 major + 2 minor đã sửa ở `f30a2bb`; vòng 2 xác nhận 0 blocker, 0 major, 0 minor, 0 nit). Chi tiết: [review.md](https://github.com/votuandi/noidi/blob/story/e06-us03-meo-sua-loi-bang-tieng-viet/docs/work/E06-US03/review.md).
