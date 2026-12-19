### Các bước đã xong

- **Bước 1 — Migration DB & pgTAP test:**
  - Tạo `db/migrations/20261219213000_speech_recordings_retention.sql` thêm cột `profile.recording_retention_days` (mặc định 30, nhận `0 | 7 | 30 | 90`), cột `speech_attempt.audio_expires_at`, constraint `speech_attempt_audio_expires_check` và partial index `speech_attempt_audio_expires_idx`.
  - Tạo `db/tests/17_speech_recordings_retention.test.sql` (16 assertions pgTAP) kiểm tra cột, default, check constraint và RLS giữa user A và user B.
  - Lưu ý: phần chạy DB (`npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db`) chưa xác minh trong phiên implement này, chờ điều phối viên chạy ở Pha 3c.
- **Bước 2 — Server lưu & tải bản ghi `first` / `best`:**
  - Cập nhật `src/lib/scoring/types.ts` thêm `SavedRecordingView`, `SavedRecordingPair` và `savedRecordings?` trên `AssessmentResult`.
  - Tạo `src/lib/scoring/recordings.ts` và `src/lib/scoring/recordings.test.ts` cài đặt `speechItemKey`, `selectFirstAndBestRecordings`, `decideRecordingStorage`, `toSavedRecordingPair` (chỉ ký URL cho chính chủ), `groupSavedRecordingsByItemKey`.
  - Cập nhật `src/app/api/speech-assess/route.ts` và `src/app/api/speech-assess/route.test.ts`: lưu bản đầu & bản tốt nhất khi `persist=1`, cắt tỉa file `best` cũ (best-effort `deleteObject`), bỏ qua lưu khi `recording_retention_days = 0` hoặc `persist=0`, không để lộ `audio_path` thô.
  - Cập nhật `src/lib/scoring/client.ts` và `src/features/player/data.ts` để giữ và tải `savedSpeechRecordings` kèm signed URL.
- **Bước 3 — Module thuần `waveform.ts` và `compare.ts`:**
  - Tạo `src/features/shadowing/waveform.ts`, `src/features/shadowing/waveform.test.ts`, `src/features/shadowing/compare.ts`, `src/features/shadowing/compare.test.ts`.
- **Bước 4 — Copy tiếng Việt & Component `ComparePanel`:**
  - Cập nhật `src/content/shadowing.ts` thêm `repeat.compare`.
  - Tạo `src/features/shadowing/components/compare-panel.tsx` (2 dạng sóng trên – dưới, phát tuần tự với khoảng nghỉ 250 ms, đổi thứ tự, lặp, bấm từ, chọn bản đầu/tốt nhất, dừng sạch khi ẩn tab/unmount, tôn trọng `useReducedMotion`) và `src/features/shadowing/components/compare-panel.test.tsx`.
- **Bước 5 — Tích hợp vào `RepeatSession`, `ShadowingStep`, `LessonFlow` và trang học:**
  - Cập nhật `src/features/shadowing/components/repeat-session.tsx`, `src/features/shadowing/components/repeat-session.test.tsx`, `src/features/shadowing/components/shadowing-step.tsx`, `src/features/listening/components/lesson-flow.tsx`, `src/app/(app)/lesson/[slug]/learn/page.tsx`.

### Lệnh xác minh

- `test -f db/migrations/20261219213000_speech_recordings_retention.sql && test -f db/tests/17_speech_recordings_retention.test.sql` → Đạt (chưa chạy Postgres/pgTAP; điều phối viên chạy ở Pha 3c).
- `node scripts/agents/verify.mjs lint types test` → ĐẠT cả 3 (`lint`, `types`, `test`).

### Chặn

(Không có)

### Ghi chú cho reviewer

- **Ruling:** Tách bộ điều phối phát tuần tự `createComparePlaybackController` trong `src/features/shadowing/components/compare-panel.tsx` và kiểm thử bằng `renderToStaticMarkup` kết hợp unit test controller trong `compare-panel.test.tsx` — Lý do: `package.json` không cài `jsdom` hay `@testing-library/react` và không được thêm thư viện ngoài; cách này khớp hoàn toàn với `repeat-session.test.tsx` và `pronunciation-feedback.test.tsx` hiện có trong repo — Cái giá nếu sai: tương tác DOM thật (click nút, `visibilitychange` thật trên trình duyệt) cần được xác minh thêm ở bước kiểm tra UI/Playwright.
- Cần chạy `npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db` ngoài sandbox để sinh lại `database.types.ts` và chạy pgTAP test `17_speech_recordings_retention.test.sql`.


## Kiểm tra UI

- **Môi trường & cách chạy:** `http://localhost:8050` (`NOIDI_SPEECH_FAKE=1`), đăng nhập bằng email test `ui-e05-us05@test.local` lấy mã OTP 6 số từ Mailpit (`127.0.0.1:55080`), mở `/lesson/standup-delay-b1/learn` → bước **Shadowing** → **Nghe – nhắc lại** (`Bắt đầu luyện`) → chuyển **Thủ công** → **Bắt đầu câu** → **Bấm để nói** → **Dừng ghi** → bấm **So sánh** để mở `ComparePanel`.
  - *Lưu ý công cụ:* MCP `noidi_playwright` báo lỗi `Chromium distribution 'chrome' is not found at /opt/google/chrome/chrome`, nên đã chạy trực tiếp Playwright (`node_modules/playwright` + Chromium đi kèm với `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`) và đóng trình duyệt sạch sau khi kiểm tra.
- **Kiểm tra tương tác & a11y (`ComparePanel`):**
  - 2 hàng dạng sóng xếp trên – dưới (`Câu gốc · 2.3s` màu `azure`, `Giọng của bạn · 1.3s` màu `tangerine`), mỗi hàng 56 thanh SVG (`aria-hidden="true"`), thời lượng dùng `tabular-nums`.
  - Đổi thứ tự hoạt động: `Gốc → Bạn` ↔ `Bạn → Gốc`.
  - Nút `Lặp` cập nhật `aria-pressed` (`false` ↔ `true`).
  - Bấm chip từ tiếng Anh (`lang="en"`, có icon + nhãn `sr-only` trạng thái) cập nhật `aria-pressed="true"`; bấm `Cả câu` quay lại toàn câu.
  - Vùng trạng thái có `role="status" aria-live="polite"` (`Sẵn sàng phát so sánh.`), nút đóng có `aria-label="Đóng so sánh"`.
- **Kết quả theo viewport:**

| Màn hình / Viewport | Tràn ngang (`scrollWidth / clientWidth`) | Vùng chạm nút/chip (≥ 44 px) | Bố cục & đối chiếu UI spec | Ảnh chụp |
| --- | --- | --- | --- | --- |
| `ComparePanel` · `375×812` | Đạt (`375 / 375`) | Đạt (11/11 nút ≥ 44×44 px) | Đạt — 2 sóng xếp dọc, cụm nút `flex-wrap` không tràn. *Ghi chú nhỏ:* do lồng nhiều khung có padding, chiều rộng panel còn `221 px` khiến tiêu đề xuống 3 dòng và 3 nút điều khiển xếp thành 3 hàng (không vỡ bố cục). | `docs/work/E05-US05/screens/compare-375.png` |
| `ComparePanel` · `768×1024` | Đạt (`768 / 768`) | Đạt (11/11 nút ≥ 44×44 px) | Đạt — thanh điều khiển (`Phát so sánh`, `Gốc → Bạn`, `Lặp`) nằm gọn 1 hàng, 2 sóng xếp trên – dưới (`558 px`). | `docs/work/E05-US05/screens/compare-768.png` |
| `ComparePanel` · `1280×800` | Đạt (`1280 / 1280`) | Đạt (11/11 nút ≥ 44×44 px) | Đạt — thanh điều khiển 1 hàng, 2 sóng xếp trên – dưới (`622 px`), chip từ gọn gàng. | `docs/work/E05-US05/screens/compare-1280.png` |

- **Console errors / Page errors:** Không có (`0` console errors, `0` console warnings, `0` page errors).
