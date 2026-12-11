## E03-US05 · Chạm từ để tra và lưu

Story: [E03-US05](https://github.com/votuandi/noidi/blob/story/e03-us05-cham-tu-de-tra-va-luu/docs/plan/stories/E03-US05.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e03-us05-cham-tu-de-tra-va-luu/docs/work/E03-US05/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e03-us05-cham-tu-de-tra-va-luu/docs/work/E03-US05/cooking.md)

### Tóm tắt

Người học chạm vào từ hoặc chạm giữ (hoặc `Shift+←/→` + `Enter`) chọn cụm trong phụ đề để xem IPA, nghĩa tiếng Việt theo ngữ cảnh, nghe lại từ và lưu vào sổ từ mà không rời bài. Audio tự tạm dừng khi mở thẻ và tiếp tục từ đầu câu khi đóng; nghĩa đã duyệt được ưu tiên trên nghĩa tự động (Free Dictionary + OpenAI Responses `store: false`, cache theo ngữ cảnh câu). Admin xem tổng số lượt tra theo từ (cả từ trong và ngoài danh sách vocab) ở tab Chú thích mà không lưu danh tính người tra.

### Tiêu chí chấp nhận

- [x] Từ có trong danh sách từ vựng của bài hiện nghĩa đã duyệt (`Đã duyệt`); từ khác hiện IPA và nghĩa tự động (`Tự động`, kèm `AI theo ngữ cảnh` cho cụm) — `lookup.test.ts`, `lookup-provider.test.ts`, `lookup/route.test.ts`, `e03-us05-word-lookup.spec.ts`
- [x] Chạm giữ để chọn cụm nhiều từ (+ hỗ trợ bàn phím `Shift+ArrowRight`/`ArrowLeft` + `Enter`) — `lookup.test.ts`, `e03-us05-word-lookup.spec.ts`
- [x] Lưu vào `vocab_item` kèm câu ngữ cảnh và khoảng thời gian audio của câu (snapshot từ server, chống giả mạo) — `13_vocab_lookup.test.sql`, `vocab/route.test.ts`, `e03-us05-word-lookup.spec.ts`
- [x] Đóng thẻ thì audio tiếp tục từ đầu câu đang dở (`Đóng` hoặc `Escape`) — `e03-us05-word-lookup.spec.ts`
- [x] Số lần tra chỉ đếm theo từ, không lưu ai tra; admin xem cột và bảng từ ngoài danh sách — `13_vocab_lookup.test.sql`, `e03-us05-word-lookup.spec.ts`

### Cách kiểm thử

```bash
npm run db:start
npm run db:reset
node scripts/agents/verify.mjs
node scripts/agents/verify.mjs db
NOIDI_LOOKUP_FAKE=1 npx playwright test tests/e2e/e03-us05-word-lookup.spec.ts tests/e2e/e03-us03-captions.spec.ts
```

Kiểm tra tay: mở `/lesson/standup-delay-b1/learn` → lượt nghe 2 → chạm từ `finished` (thấy nhãn `Đã duyệt`) → đóng thẻ (audio phát tiếp từ đầu câu) → chạm từ `Yesterday` (thấy `Tự động`) → bấm `Lưu` → kiểm tra `vocab_item` trong DB và mở `/admin/lessons/<slug>/captions` để xem số lần tra.

### Giao diện

Đã kiểm tra bằng Playwright MCP (`ui-verifier`) ở 3 khổ **375 / 768 / 1280 px** trên `/lesson/standup-delay-b1/learn` (thẻ tra từ duyệt & tự động) và `/admin/lessons/standup-delay-b1/captions`: **0 chỗ lệch**, 0 lỗi console/network.

### Thay đổi dữ liệu / môi trường

- Migration: `db/migrations/20261211140000_vocab_lookup.sql` (thêm cột snapshot vào `vocab_item`; thêm `vocab_lookup_cache`, `vocab_lookup_count`, `vocab_lookup_dedup`, `vocab_lookup_quota`, RLS và 4 RPC `security definer`).
- Biến môi trường mới (đã thêm vào `.env.example`): `NOIDI_LOOKUP_ENABLED=0` (đóng mặc định), `NOIDI_LOOKUP_MODEL=gpt-4.1-mini`, `NOIDI_LOOKUP_FAKE=0`.

### Rủi ro và việc còn lại

- Độ trễ thật cho nhánh cache-miss (Free Dictionary + OpenAI) cần chạy `scripts/measure-lookup-latency.mjs` khi bật `NOIDI_LOOKUP_ENABLED=1` với `OPENAI_API_KEY` thật (chưa bật mạng thật trong lượt kiểm tra offline).
- Lưu ý: Next.js 16.4.3 hiển thị nhắc nâng cấp bảo mật khi build/dev (không thuộc phạm vi story này).

### Trước khi merge

- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` sau 2 vòng review độc lập (vòng 1: 1 blocker + 3 major + 2 minor + 1 nit → đã sửa toàn bộ; vòng 2: 0 phát hiện còn mở).
- Vòng 1: https://github.com/votuandi/noidi/pull/27#issuecomment-7613985815
- Vòng 2: https://github.com/votuandi/noidi/pull/27#issuecomment-7614216249
