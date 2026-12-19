## E06-US01 · Chấm điểm câu qua lớp adapter

Story: [E06-US01](https://github.com/votuandi/noidi/blob/story/e06-us01-cham-diem-cau-qua-lop-adapter/docs/plan/stories/E06-US01.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e06-us01-cham-diem-cau-qua-lop-adapter/docs/work/E06-US01/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e06-us01-cham-diem-cau-qua-lop-adapter/docs/work/E06-US01/cooking.md)

### Tóm tắt

Xây dựng lớp adapter chấm phát âm thống nhất (`PronunciationAdapter.assess(audio, referenceText, locale)`) trong `src/lib/scoring/` với nhà cung cấp mặc định là **Azure Pronunciation Assessment** (theo ADR 0002) và bộ chấm giả lập offline (`NOIDI_SPEECH_FAKE=1`). Cấp token ngắn hạn (≤ 10 phút) qua `/api/speech-token` (khóa Azure không bao giờ rời server) và kiểm soát giới hạn số giây chấm mỗi người mỗi ngày ngay tại server (`/api/speech-assess`, tự đo thời lượng từ byte WAV, khóa in-flight, RLS chặn client ghi/xóa `speech_usage_log`). Bổ sung phần **Chấm phát âm** trên `/admin/settings/ai`, 3 thẻ thống kê trên `/admin/dashboard` và trang dev `/dev/scoring` (fail-closed ở production) để thử chấm câu và ghi đủ 40 bản `sNN-correct|error.wav` cho bước kiểm chứng giọng thật.

### Tiêu chí chấp nhận

- [x] Interface `assess(audio, referenceText, locale)` trả về điểm tổng, chính xác, trôi chảy, đầy đủ, ngữ điệu (nếu có), danh sách từ (điểm, sai/thiếu/thừa, thời điểm ms) và âm vị với điểm — `src/lib/scoring/{types,azure,fake,client}.ts` + unit tests (`azure.test.ts`, `fake.test.ts`, `client.test.ts`).
- [x] Ký hiệu âm vị của nhà cung cấp được chuyển về IPA — `src/lib/scoring/phonemes.ts` + `phonemes.test.ts` + `PhonemeAlphabet: "IPA"` trên Azure REST API.
- [x] Token sống tối đa 10 phút; khóa API không bao giờ xuống trình duyệt — `src/lib/scoring/token.ts` (`MAX_SPEECH_TOKEN_TTL_SECONDS = 600`), `POST /api/speech-token` + unit tests (`token.test.ts`, `speech-token/route.test.ts`).
- [x] Mất mạng hoặc quá 8 giây: báo lỗi thân thiện, nút "Chấm lại" dùng lại bản ghi vừa thu — `DEFAULT_ASSESS_TIMEOUT_MS = 8000` ở cả server/client adapter + nút **Chấm lại** giữ nguyên blob WAV trên `/dev/scoring` (`azure.test.ts`, `client.test.ts`).
- [x] Đếm số giây audio đã chấm mỗi người mỗi ngày; vượt giới hạn admin thì tạm dừng chấm, vẫn cho nghe và ghi âm; đếm và chặn ở server, client không tự vượt được — `speech_usage_log` (RLS chỉ SELECT, không cho `noidi_app` INSERT/UPDATE/DELETE), `parseWavInfo()` đo từ byte WAV ở server, khóa in-flight trong `/api/speech-assess`, pgTAP `db/tests/16_speech_scoring.test.sql` + `speech-assess/route.test.ts`.
- [x] Admin `/admin/settings/ai` thêm phần **Chấm phát âm** (nhà cung cấp + giới hạn giây/người/ngày) và `/admin/dashboard` thêm 3 thẻ (giây đã chấm hôm nay, số người chạm giới hạn, độ trễ p95 7 ngày) — `saveSpeechSettingsAction`, `admin_speech_stats()`, unit tests + pgTAP + kiểm tra UI Playwright 375/768/1280 px.
- [x] Trang dev `/dev/scoring` ghi được 40 bản `sNN-correct|error.wav` từ `spikes/pronunciation/data/sentences.json` vào `spikes/pronunciation/recordings/raw/` (cổng fail-closed ở production) — `POST /api/dev/spike-recording` + `route.test.ts` + Playwright UI check. *(Bước ghi 40 bản giọng thật + kiểm `labels.json` + chạy `spike report` để chốt ADR 0002 là bước kiểm tay sau PR.)*

### Cách kiểm thử

```bash
npm run db:start
npm run db:reset
npm run db:check
npm run check
NOIDI_SPEECH_FAKE=1 npm run dev
# 1. Đăng nhập admin → /admin/settings/ai → phần Chấm phát âm: chọn nhà cung cấp & đặt giới hạn 30 giây/ngày → Lưu.
# 2. Mở /dev/scoring → ghi âm, nghe lại, bấm Chấm điểm nhiều lần cho tới khi chạm 30 s → app báo tạm dừng chấm, vẫn nghe và ghi âm được.
# 3. Chuyển tab "40 bản Spike" → ghi & lưu thử s01-correct.wav.
# 4. Mở /admin/dashboard → xem 3 thẻ Chấm phát âm (Giây đã chấm hôm nay, Người chạm giới hạn, Độ trễ p95 7 ngày).
```

### Giao diện

Đã kiểm tra bằng Playwright Chromium ở 3 kích thước **375×812**, **768×1024**, **1280×800** cho `/admin/settings/ai`, `/admin/dashboard` và `/dev/scoring` (cả 2 tab):
- 0 lỗi console, 0 page error, 0 request 5xx.
- Không tràn ngang (`scrollWidth === clientWidth`) trên cả 3 kích thước.
- Đã sửa 3 lỗi phát hiện trong lần kiểm UI đầu (tràn ngang `<select>` ở 375 px, hiển thị `Cả câu:` khi `word: null` trên tab Spike, giữ giá trị `<select>` sau khi lưu Server Action) và kiểm tra lại đạt 100%.

### Thay đổi dữ liệu / môi trường

- Migration: `db/migrations/20261219160000_speech_scoring.sql` (mở rộng `ai_setting`, `ai_setting_event`; tạo `speech_usage_log` + RLS; tạo `admin_speech_stats()`; pgTAP `db/tests/16_speech_scoring.test.sql`; cập nhật `src/lib/db/types.ts`).
- Biến môi trường mới: `NOIDI_SPEECH_FAKE=0` (chỉ server, thêm vào `.env.example`). Tái sử dụng `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `AUTH_SECRET`.

### Rủi ro và việc còn lại

- Bước kiểm chứng bằng giọng thật (ghi 40 bản qua `/dev/scoring`, nhờ người tiếng Anh tốt duyệt `spikes/pronunciation/data/labels.json`, chạy `spike prepare`, `spike run --provider azure`, `spike report` để chốt trạng thái `docs/adr/0002-may-cham-phat-am.md`) thực hiện thủ công trước khi bắt đầu E06-US02.
- Cảnh báo bảo mật của Next.js 16.4.3 khi chạy `next build`/`next dev`: không nâng cấp ngoài phạm vi story; cần xử lý riêng nếu muốn nâng cấp Next.js.

### Trước khi merge

- [ ] Đã xem link preview
- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

`approved` sau 2 vòng review độc lập (`story-reviewer`, 0 blocker / 0 major / 0 minor còn lại; đã vá blocker chống giả WAV header + 4 điểm minor/nit từ vòng 1). Chi tiết: [review.md](https://github.com/votuandi/noidi/blob/story/e06-us01-cham-diem-cau-qua-lop-adapter/docs/work/E06-US01/review.md).
