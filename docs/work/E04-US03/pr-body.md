## E04-US03 · Chép chính tả từng câu

Story: [E04-US03](https://github.com/votuandi/noidi/blob/story/e04-us03-chep-chinh-ta-tung-cau/docs/plan/stories/E04-US03.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e04-us03-chep-chinh-ta-tung-cau/docs/work/E04-US03/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e04-us03-chep-chinh-ta-tung-cau/docs/work/E04-US03/cooking.md)

### Tóm tắt

Triển khai đầy đủ tính năng **Chép chính tả từng câu** cho cả người học (tab Chép chính tả trong bước Bài test của `/lesson/[slug]/learn`), trang xem trước admin (`/admin/lessons/[slug]/preview`), và nút **Làm thử** + **Thêm câu** (3–5 câu) trong tab Bài test của Admin CMS (`/admin/lessons/[slug]/tests`). Bộ chấm điểm thuần (`src/features/tests/dictation.ts`) căn chuỗi theo từ bằng Levenshtein có hỗ trợ viết tắt 2 chiều (`I'm` ↔ `I am`), phân loại 5 nhóm lỗi nghe, tính điểm phạt nhẹ từ thừa, và tính khoảng audio `[startMs, endMs]` để bấm nghe lại đúng từ lỗi; phía server mở rộng `POST /api/test-attempt` cho `type: "dictation"` lưu `test_attempt` theo phiên bản đã ghim.

### Tiêu chí chấp nhận

- [x] Căn hai chuỗi theo từ (khoảng cách chỉnh sửa); bỏ qua hoa thường và dấu câu; coi viết tắt và dạng đầy đủ là tương đương (`I'm` = `I am`) — unit test `src/features/tests/dictation.test.ts`
- [x] Phân loại tự động từng lỗi: thiếu âm cuối (`-s`, `-ed`), thiếu từ chức năng, thiếu từ, sai từ, thừa từ — unit test `dictation.test.ts` & Playwright UI
- [x] Điểm câu = tỷ lệ từ đúng (phạt nhẹ từ thừa `correct / max(ref, input)`); lưu từng lỗi kèm nhóm — `src/app/api/test-attempt/route.test.ts`
- [x] Bấm vào lỗi phát đoạn audio của đúng từ đó (`[s - 80ms, e + 80ms]`, lỗi thừa phát khoảng giữa 2 từ kề) — unit test `dictation.test.ts` & Playwright UI
- [x] Admin chọn/đổi/thêm 3–5 câu và **Làm thử** không lưu kết quả — `DictationSection` trong `tests-editor.tsx` & Playwright UI

### Cách kiểm thử

```bash
npm run dev
# 1. Vào /admin/lessons/<slug>/tests (bài local có tests.json), phần Chép chính tả:
#    thử nút Thêm câu (tối đa 5), bấm "Làm thử chép chính tả", gõ cố bỏ "-s" và bỏ "to",
#    bấm "Kiểm tra" -> xác nhận màu/nhãn "Thiếu âm cuối", "Thiếu từ chức năng", bấm vào lỗi nghe đúng từ đó,
#    và không gọi POST /api/test-attempt.
# 2. Vào /lesson/standup-delay-b1/learn -> bước Bài test -> tab Chép chính tả:
#    thử nút Nghe (tối đa 3 lượt), nút tốc độ 1x/0.75x, gõ câu và bấm Kiểm tra -> lưu test_attempt (200 OK).
```

### Giao diện

Đã kiểm tra bằng Playwright MCP ở 3 khổ `375 / 768 / 1280 px` trên `/admin/lessons/<slug>/tests`, `/lesson/standup-delay-b1/learn` (tab Chép chính tả), và `/admin/lessons/standup-delay-b1/preview?source=db`: 0 lỗi console, 0 request lỗi, 0 blocker/major; 2 góp ý minor a11y (`min-w-11` cho nút từ lỗi ngắn, bỏ `focus:outline-none` trên textarea để giữ viền focus toàn cục) đã sửa ngay.

### Thay đổi dữ liệu / môi trường

- Migration: không (dùng bảng `public.test_attempt` hiện có với `type = 'dictation'`)
- Biến môi trường mới: không

### Rủi ro và việc còn lại

- Tổng hợp điểm nghe 4 phần và ưu tiên câu nghe sót sang shadowing thuộc E04-US05.
- Đã kiểm tra không mở rộng `'s` sở hữu cách (`client's`, `Priya's`) khi chuẩn hóa viết tắt.

### Trước khi merge

- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

**Approved** (vòng 1 · 0 blocker, 0 major, 3 minor) — xem [comment review](https://github.com/votuandi/noidi/pull/30#issuecomment-7836909014).
