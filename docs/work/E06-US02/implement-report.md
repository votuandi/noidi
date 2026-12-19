## Báo cáo implement · E06-US02 (2026-12-19)

### Các bước đã xong

- [x] **Bước 1** — Tạo migration `db/migrations/20261219193000_speech_color_thresholds.sql` (hàm `is_valid_speech_color_thresholds` + cột `speech_color_thresholds` trên `public.ai_setting`), bổ sung 4 ca pgTAP trong `db/tests/16_speech_scoring.test.sql` (`plan(24)`), chạy `npm run db:reset && npm run db:types` sinh lại `src/lib/db/types.ts`.
- [x] **Bước 2** — Tạo `src/lib/scoring/thresholds.ts` và `src/lib/scoring/thresholds.test.ts` (7/7 test đạt).
- [x] **Bước 3** — Tạo `src/features/scoring/feedback.ts` và `src/features/scoring/feedback.test.ts` (8/8 test đạt).
- [x] **Bước 4** — Mở rộng `src/content/admin.ts`, `src/features/admin/ai-settings.ts`, `src/app/admin/settings/ai/actions.ts`, `src/features/admin/components/ai-settings-client.tsx` và bổ sung test trong `src/app/admin/settings/ai/actions.test.ts` (12/12 test đạt) cùng cập nhật snapshot trong `src/features/admin/ai-settings.test.ts`.
- [x] **Bước 5** — Cập nhật `src/content/shadowing.ts`, tạo `src/features/scoring/components/pronunciation-feedback.tsx` và `src/features/scoring/components/pronunciation-feedback.test.tsx` (3/3 test đạt).
- [x] **Bước 6** — Tích hợp `ipa` trong `PlayerWord`, `words` trong `PracticeItem`, đọc `learnerLevel`/`speechThresholds`/`previousSpeechScores` trong `getLearnLesson`, nối qua `LessonFlow` → `ShadowingStep` → `RepeatSession` (kèm quản lý `lastWavUrl` + `URL.revokeObjectURL`, `previousScores`, thay `RepeatWordList` bằng `PronunciationFeedback`), cập nhật `/lesson/[slug]/learn`, `/admin/lessons/[slug]/preview`, và bổ sung test trong `repeat-session.test.tsx` (9/9 test đạt).
- [x] **Bước 7** — Tích hợp `speechThresholds`, bộ chọn trình độ áp ngưỡng màu, lưu điểm trước theo câu và `<PronunciationFeedback>` vào `/dev/scoring` (`page.tsx` + `scoring-dev-client.tsx`), cập nhật `docs/context/architecture.md`.

### Lệnh xác minh

- `npm run db:reset && npm run db:types` → ĐẠT
- `node scripts/agents/verify.mjs db` → ĐẠT (17/17 file pgTAP, trong đó `16_speech_scoring.test.sql` 24/24)
- `node node_modules/vitest/vitest.mjs run src/lib/scoring/thresholds.test.ts` → ĐẠT (7/7)
- `node node_modules/vitest/vitest.mjs run src/features/scoring/feedback.test.ts` → ĐẠT (8/8)
- `node node_modules/vitest/vitest.mjs run src/app/admin/settings/ai/actions.test.ts` → ĐẠT (12/12)
- `node node_modules/vitest/vitest.mjs run src/features/scoring/components/pronunciation-feedback.test.tsx` → ĐẠT (3/3)
- `node node_modules/vitest/vitest.mjs run src/features/shadowing/components/repeat-session.test.tsx` → ĐẠT (9/9)
- `node scripts/agents/verify.mjs` → ĐẠT `lint`, `types`, `test` (88/88 file, 643 passed), `schema`, `seed`, `skills`, `pipeline`
- `node scripts/agents/verify.mjs build` → ĐẠT `build` (sau khi chạy lại do cảnh báo một lần `SecurityFatalError` khuyến nghị nâng cấp Next.js; không cài/nâng gói theo quy tắc implementer)

### Chặn

*(Không có.)*

### Ghi chú cho reviewer

- **Ruling 1:** Tách helper thuần phía client (`CLIENT_THRESHOLD_LEVEL_KEYS`, `CLIENT_DEFAULT_SPEECH_THRESHOLDS`, `resolveClientThresholds`) trong `src/features/scoring/feedback.ts` và chỉ dùng `import type` từ `src/lib/scoring/thresholds.ts` trong các client component — vì `src/lib/scoring/thresholds.ts` import `system` từ `../db/pool` (`pg`), nếu client component import runtime từ file này sẽ kéo `pg` vào client bundle gây lỗi `next build` — cái giá nếu sai: phải giữ đồng bộ mặc định 80/60 và A2 70/50 ở 2 hằng số nếu đổi mặc định trong tương lai.
- **Ruling 2:** Dùng `renderToStaticMarkup` (theo đúng mẫu `repeat-session.test.tsx`) kèm prop tùy chọn `initialSelectedIndex?: number | null` trên `PronunciationFeedback` để test thẻ chi tiết từ trong `pronunciation-feedback.test.tsx` — vì dự án không cài `jsdom` hay `@testing-library/react` và không được thêm gói mới — cái giá nếu sai: tương tác click/Escape trên trình duyệt thật cần được kiểm tra bổ sung ở bước Playwright UI.
- **Ruling 3:** Cập nhật kỳ vọng `toEqual` trong `src/features/admin/ai-settings.test.ts` (không liệt kê trong Bản đồ thay đổi) để khớp trường `speechColorThresholds` mới của `defaultAiSettings()` — vì thêm trường vào `AiSettingsSnapshot` làm test cũ báo lệch key — cái giá nếu sai: gần như bằng 0, chỉ là test snapshot cũ.


## Kiểm tra UI

- **Môi trường & công cụ:** Dev server local `http://localhost:8050` (đã tự khởi động với `NOIDI_SPEECH_FAKE=1` và tắt sau khi xong). MCP `noidi_playwright` không khởi chạy được do thiếu `/opt/google/chrome/chrome` trên máy, nên đã kiểm tra trực tiếp bằng Playwright Chromium 156 (`node_modules/playwright`) trên 3 khổ **375 / 768 / 1280 px**.
- **Ảnh chụp đã lưu (`docs/work/E06-US02/screens/`):**
  - `admin-ai-settings-375.png`, `admin-ai-settings-768.png`, `admin-ai-settings-1280.png`
  - `dev-scoring-375.png`, `dev-scoring-768.png`, `dev-scoring-1280.png`
- **`/admin/settings/ai` (khối Chấm phát âm → Ngưỡng màu theo trình độ):**
  - Hiển thị đủ 4 mức mặc định (**Mặc định 80/60**, **A2 70/50**, **B1 80/60**, **B2 80/60**), lưới 1 cột ở 375 px và 2 cột ở 768/1280 px, không tràn ngang (`scrollWidth === innerWidth`).
  - Thử nhập sai (`A2`: Tốt 55, Cần chỉnh 60) → chặn đúng và hiện cảnh báo `"Trình độ A2: ngưỡng Cần chỉnh (60) phải nhỏ hơn ngưỡng Tốt (55)."`.
  - Đổi `A2` sang `68/48` → lưu thành công (`"Đã lưu cài đặt chấm phát âm."`), giữ nguyên `68/48` sau reload; đã đặt lại mặc định `70/50` và xác nhận sau reload.
- **`/dev/scoring` (`PronunciationFeedback`):**
  - Kiểm tra cả luồng thật (nạp WAV) và kịch bản đầy đủ 5 trạng thái từ (`Tốt`, `Cần chỉnh`, `Sai`, `Bỏ sót` gạch chân đứt, `Từ thừa` mờ `opacity-60`) qua 2 lần chấm (`70/100` → `82/100`).
  - Đổi bộ chọn trình độ từ **Mặc định (80/60)** sang **A2 (70/50)**: nhãn ngưỡng cập nhật `Ngưỡng A2: ≥70 · ≥50` và đổi màu từ tương ứng (`you` 74: `Cần chỉnh` → `Tốt`; `please` 55: `Sai` → `Cần chỉnh`).
  - Chấm lần 2 hiện badge chênh lệch `+12 so với lần trước`.
  - Chạm từ `"send"` mở thẻ chi tiết có `IPA chuẩn: /send/`, danh sách `Âm vị` đánh dấu âm thấp `/d/ 28`, nút `"Nghe từ của mình"`, nút đóng có `aria-label="Đóng chi tiết từ"`, phím `Escape` đóng thẻ; khối `Lỗi cần sửa trước` hiện đúng tối đa 2 lỗi theo thứ tự (`Thiếu từ` → `Thiếu âm cuối`).
  - Không tràn ngang ở cả 3 khổ 375 / 768 / 1280 px.
- **Console, mạng & a11y:**
  - `0` console errors; `0` failed network requests trên `/admin/settings/ai` và `/dev/scoring`.
  - Toàn bộ 8 ô ngưỡng có `<label htmlFor>`; toàn bộ nút có tên truy cập; tất cả chip từ đạt vùng chạm tối thiểu `44 px` (`min-h-11`), có `lang="en"`, có đồng thời biểu tượng SVG và nhãn `.sr-only` (không chỉ dựa vào màu).
- **Tổng hợp chỗ lệch:** 0 cao · 0 trung bình · 0 thấp.
