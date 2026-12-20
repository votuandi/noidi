# Implement Report · E05-US04 · Shadow không chữ và shadow cả đoạn

### Các bước đã xong

- [x] Bước 1 — Migration `db/migrations/20261220110000_shadow_blind_gate.sql` thêm `profile.shadow_blind_require_pass` (mặc định `true`), test pgTAP `db/tests/20_shadow_blind_gate.test.sql` và cập nhật `src/lib/db/types.ts`.
- [x] Bước 2 — Thêm mục **Luyện nói (Shadowing)** tại `/settings` (`src/app/(app)/settings/actions.ts`, `shadow-settings-card.tsx`, `page.tsx`) và copy tiếng Việt trong `src/content/shadowing.ts`.
- [x] Bước 3 — Thêm logic thuần `PEEK_DURATION_MS`, `canAccessShadowBlind()`, `buildShadowFullHistory()`, `summarizeShadowFullComparison()` trong `src/features/shadowing/passages.ts` + unit tests `passages.test.ts`.
- [x] Bước 4 — Mở rộng `src/lib/scoring/*` (`types.ts`, `wav.ts`, `azure.ts`, `fake.ts`, `client.ts`) và `POST /api/speech-assess` cho `shadow_blind` (kiểm khóa server 403 + validate/lưu `peekCount`) và `shadow_passage` (180s / 6MB / 4000 ký tự / timeout 30s, 1 bản ghi, trả `shadowFullComparison`) + unit tests `route.test.ts`.
- [x] Bước 5 — Cập nhật `getLearnLesson()` (`src/features/player/data.ts`), `LessonFlow` (`src/features/listening/components/lesson-flow.tsx`) và `src/app/(app)/lesson/[slug]/learn/page.tsx` truyền `hasPassedShadowText`, `shadowBlindRequirePass`, `shadowFullHistory`.
- [x] Bước 6 — Mở rộng `ShadowTextSession` hỗ trợ `variant="blind"` (ẩn chữ, nút Nhìn trộm 3 giây + `peekCount`, `onPassedShadowText`), tạo `ShadowFullSession` (shadow cả bài 1× + so sánh lần đầu & lần tốt nhất + chi tiết từng câu) và tích hợp vào `ShadowingStep`.
- [x] Bước 7 — Bổ sung unit tests trong `shadow-text-session.test.tsx`, `shadow-full-session.test.tsx`, `shadowing-step.test.tsx`.

### Lệnh xác minh

- `node scripts/agents/verify.mjs` → **ĐẠT** (`lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`, `build`).
- `npm run db:check` → **ĐẠT** (migrations, pgTAP gồm `20_shadow_blind_gate.test.sql`, db types).

### Kiểm tra UI

- Kiểm tra tĩnh SSR/component bằng Vitest (`shadow-text-session.test.tsx`, `shadow-full-session.test.tsx`, `shadowing-step.test.tsx`) xác nhận đủ các trạng thái khóa loa, khóa chưa đạt Shadow có chữ (có link `/settings`), mở khóa, nhìn trộm 3 giây, và so sánh lần đầu / lần tốt nhất.
- Không có ảnh chụp Playwright trong lượt này (trình duyệt kiểm tra thủ công ở preview PR cho 375/768/1280 px).

### Chặn

- Không có.

### Ghi chú cho reviewer

- Sửa lỗi TS nhỏ ở `shadowing-step.test.tsx` (bỏ field `echoRatio`/`checkedAt` thừa không thuộc `MicCheckResult`).
- `AzurePronunciationAdapter` và `FakePronunciationAdapter` nay truyền `getModeAudioLimits(options?.mode)` vào `parseWavInfo()` để không chặn bản ghi 45s (`shadow_text`/`shadow_blind`) và 180s/6MB (`shadow_passage`).
