## E03-US04 · Điều khiển phát: tốc độ, từng câu, lặp lại

Story: [E03-US04](https://github.com/votuandi/noidi/blob/story/e03-us04-dieu-khien-phat-toc-do-tung-cau-lap/docs/plan/stories/E03-US04.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e03-us04-dieu-khien-phat-toc-do-tung-cau-lap/docs/work/E03-US04/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e03-us04-dieu-khien-phat-toc-do-tung-cau-lap/docs/work/E03-US04/cooking.md)

### Tóm tắt

Thêm trình phát dùng chung `LessonPlayer` (`src/features/player/`) cho người học và admin. Trình phát có phát/dừng, ◀ ▶ từng câu, lặp câu, lặp đoạn A–B theo câu, 6 mức tốc độ giữ cao độ và phím tắt Space ← → R S. Nút **Bắt đầu** mở `/lesson/[slug]/learn`; vị trí được lưu mỗi 5 giây và khi rời trang qua `POST /api/progress`, gồm kiểm Origin, phiên, kích thước body, bài published, rồi ghi vào RLS. Admin xem trước bài ở `/admin/lessons/[slug]/preview`: bản local được ưu tiên, `?source=db` để xem bản trong DB, và trang này không ghi tiến độ. Tab Audio dùng chính trình phát này.

### Tiêu chí chấp nhận

- [x] Tốc độ 0.5×–1.25×, giữ cao độ: `playbackRate` + `preservesPitch`, kiểm bằng e2e
- [x] Câu trước/sau, lặp câu, lặp A–B; phím Space ←/→ R S: unit `controls.test.ts` + e2e
- [x] Lưu vị trí mỗi 5 s và khi rời trang, trang xem trước không ghi: e2e kiểm tải lại thấy đúng câu và 0 request `/api/progress` ở trang preview
- [x] Bắt đầu phát < 1 s trên 4G: `e03-us04-player-perf.spec.ts` (150 ms, 1.6 Mbps), trung vị 10.7 ms
- [x] Nút ≥ 44 px: e2e đo mọi nút ở 375 px
- [x] Trang xem trước chỉ admin mở được, đọc cả bài local và bài DB (draft lẫn published): e2e + `preview.test.ts`

### Cách kiểm thử

```bash
npm run db:start && npm run db:reset
npm run dev
# Người học: /library → standup-delay-b1 → Bắt đầu → phát, 0.75×, ◀ ▶, Lặp; đóng tab, mở lại → "Tiếp tục từ câu N"
# Admin: tab Audio của một bài đang sản xuất → "Xem như người học"; /admin/lessons/system/<slug> → "Xem như người học"
npx playwright test tests/e2e/e03-us04-player.spec.ts
```

### Giao diện

Đã kiểm bằng Chromium ở 375 / 768 / 1280 px: trang giới thiệu, `/learn`, trang preview, trang bài hệ thống. Không có lỗi console. Đã sửa hai lệch nhỏ: chip trạng thái đổi sang tiếng Việt, và trang preview không còn hai `h1`. Lệch còn lại: từ 768 px, nhãn "Tốc độ" làm hàng Lặp/A–B lệch dọc so với nhóm tốc độ. Spec không yêu cầu căn hàng này nên chưa sửa.

### Thay đổi dữ liệu / môi trường

- Migration: không (dùng `lesson_progress` có sẵn, `step='listen'`, chỉ ghi `position_ms`)
- Biến môi trường mới: không

### Rủi ro và việc còn lại

- Safari iOS có thể bỏ qua `preload="auto"`, nên AC thời gian mới đo trên Chromium.
- Chưa tái tạo bằng tay các trạng thái loading và lỗi tải kèm "Thử lại".
- Hoãn từ review: gộp regex slug ở 3 chỗ, preview đọc thừa dữ liệu khi gọi `getAudioTab`, skeleton tải của preview.
- Phụ đề (E03-US03), thanh bước và lượt nghe (E03-US02) sẽ gắn vào `/learn` và trang preview.

### Trước khi merge

- [ ] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

**approved** sau 2 vòng (vòng 1 opus: 3 major, 6 minor, 4 nit; vòng 2 sonnet: approved, 3 nit mới, đã sửa N1). Chi tiết: [review.md](https://github.com/votuandi/noidi/blob/story/e03-us04-dieu-khien-phat-toc-do-tung-cau-lap/docs/work/E03-US04/review.md).

Sửa sau review: lưu vị trí khi rời trang bằng điều hướng trong app/unmount; phím tắt không cướp phím của nút/link ngoài trình phát; thanh tua gửi vị trí sau 500 ms; chỉ lưu khi đã phát/tua; đọc body `/api/progress` có giới hạn; lặp vẫn chạy khi tab ẩn; "Thử lại" giữ vị trí. Đã kiểm UI nhánh bài local (`clarify-requirement-b1`).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
