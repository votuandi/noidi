## E06-US05 · Admin: bảng lỗi phát âm của người Việt

Story: [E06-US05](https://github.com/votuandi/noidi/blob/story/e06-us05-admin-bang-loi-phat-am-cua-nguoi-viet/docs/plan/stories/E06-US05.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e06-us05-admin-bang-loi-phat-am-cua-nguoi-viet/docs/work/E06-US05/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e06-us05-admin-bang-loi-phat-am-cua-nguoi-viet/docs/work/E06-US05/cooking.md)

### Tóm tắt

Thêm trang quản trị **Lỗi phát âm** (`/admin/error-rules`) để admin soạn, tạo audio TTS mẫu, thử khớp và duyệt bảng lỗi phát âm đặc trưng của người Việt (`vn_error_rule`) ngay trên giao diện web. Tách toàn bộ schema điều kiện khớp, validator theo E06-US03, phát hiện trùng điều kiện và hàm ánh xạ `matchErrorRules()` vào một module thuần dùng chung (`src/lib/scoring/error-rules.ts`) để E06-US03 dùng lại đúng một chỗ code. Bổ sung bộ 22 luật khởi đầu trong repo cùng lệnh nạp idempotent `npm run db:seed:error-rules`.

### Tiêu chí chấp nhận

- [x] Đọc/ghi `vn_error_rule` chỉ qua server với quyền admin; người học chỉ đọc được luật đã duyệt — migration `20261219223000_vn_error_rules_admin.sql`, pgTAP `db/tests/18_vn_error_rule.test.sql` (19 assertions) & `01_lessons.test.sql`, unit test `actions.test.ts` và `route.test.ts`.
- [x] Form kiểm tra đủ trường bắt buộc theo E06-US03; điều kiện khớp lưu dạng JSON có schema — `validateErrorRuleInput()` & `normalizeMatchCondition()` trong `src/lib/scoring/error-rules.ts` + `error-rules.test.ts`.
- [x] Hai luật có điều kiện khớp trùng nhau thì cảnh báo khi lưu — `findOverlappingRules()` kiểm tra trùng chính xác, biến thể IPA và `position: "any"`, hiển thị banner cảnh báo ngay sau khi lưu (cả tạo mới lẫn cập nhật).
- [x] "Thử luật" dùng đúng hàm ánh xạ mà E06-US03 dùng cho người học (một chỗ code) — `ErrorRuleTester` gọi trực tiếp `matchErrorRules()` từ `src/lib/scoring/error-rules.ts`, có sẵn mẫu thiếu `/s/` cuối `"works"` và ô dán JSON.
- [x] Có lệnh nạp bộ luật khởi đầu từ file trong repo — `db/seed/vn-error-rules.json` (22 luật phủ đủ nhóm âm E06-US03) + `npm run db:seed:error-rules` (idempotent theo `slug`, đã xác minh chạy 2 lần liên tiếp và unit test `error-rules-seed.test.ts`).

### Cách kiểm thử

```bash
npm run db:start
npm run db:reset
npm run db:seed:error-rules
npm run db:check
NOIDI_TTS_FAKE=1 npm run dev
# Đăng nhập admin local, mở /admin/error-rules:
# 1. Xem danh sách 22 luật, lọc theo trạng thái và tìm kiếm.
# 2. Tạo luật mới, bấm "Tạo audio cho tất cả", nghe lại audio, xác nhận cảnh báo trùng nếu điều kiện giao nhau.
# 3. Mở "Thử luật" với mẫu thiếu /s/ cuối "works" -> khớp luật "Thiếu âm cuối /s/".
# 4. Đổi trạng thái luật sang "Đã duyệt".
```

### Giao diện

Đã kiểm tra `/admin/error-rules` ở 3 khổ **375 px**, **768 px**, **1280 px** bằng Playwright:
- Không tràn ngang ở cả 3 khổ (`375/375`, `768/768`, `1280/1280`).
- 0 lỗi console, 0 page error, 0 request thất bại.
- Đã xác minh toàn bộ hành trình (danh sách 22 luật, tạo luật trùng hiện ngay banner cảnh báo, tạo audio HTTP 200 & phát `/media/lessons/error-rules/...mp3`, Thử luật khớp `"works"`, Đổi sang Đã duyệt).

### Thay đổi dữ liệu / môi trường

- Migration: có — `db/migrations/20261219223000_vn_error_rules_admin.sql` (mở rộng `public.vn_error_rule`, siết RLS, tạo `public.vn_error_rule_match_log`, sinh lại `src/lib/db/types.ts`).
- Biến môi trường mới: không (dùng lại `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `NOIDI_TTS_FAKE` đã có trong `.env.example`).

### Rủi ro và việc còn lại

- Bản phát hành thật cần cấu hình `AZURE_SPEECH_KEY` và `AZURE_SPEECH_REGION` để nút Tạo audio gọi Azure Speech TTS; khi thiếu, cổng TTS đóng an toàn (fail-closed) và hiện hướng dẫn rõ.
- Hiển thị thẻ mẹo sửa lỗi cho người học và ghi `vn_error_rule_match_log` thực hiện ở story kế tiếp **E06-US03**.

### Trước khi merge

- [ ] Đã xem link preview
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` sau 2 vòng review độc lập (đã xử lý 1 major + 5 minor ở vòng 2, còn 1 nit hoãn). Xem chi tiết tại [review.md](https://github.com/votuandi/noidi/blob/story/e06-us05-admin-bang-loi-phat-am-cua-nguoi-viet/docs/work/E06-US05/review.md).
