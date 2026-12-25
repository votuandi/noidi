---
id: E05-US04
verdict: approved
round: 1
reviewer: story-reviewer
updated: 2026-12-20
---

# Review · E05-US04 · vòng 1

## Tóm tắt

Story **E05-US04** đáp ứng đầy đủ 3 tiêu chí chấp nhận, giữ đúng phạm vi `cooking.md` và vượt qua toàn bộ kiểm tra xác minh (`verify.mjs`, `db:check`). Các điểm trọng tâm bảo mật và bất đồng bộ đều được xử lý chặt: cột `profile.shadow_blind_require_pass` có RLS và test pgTAP, `POST /api/speech-assess` chặn `403 locked` trước khi gọi máy chấm và validate chặt `peekCount`/`passageSegmentIds`, timer nhìn trộm 3 giây và `MediaStream` được dọn sạch khi hủy/unmount. Không có phát hiện mức `blocker` hoặc `major`; 3 mục `minor` đã được điều phối viên sửa ngay sau vòng 1.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Chế độ không chữ chỉ mở khi đã có ít nhất một lần shadow có chữ đạt ngưỡng trong bài (tắt được trong cài đặt) | đạt | Migration `db/migrations/20261220110000_shadow_blind_gate.sql`, pgTAP `db/tests/20_shadow_blind_gate.test.sql`, `/settings` (`src/app/(app)/settings/actions.ts`, `shadow-settings-card.tsx`), server gate 403 (`src/app/api/speech-assess/route.ts:422-441`, `route.test.ts:1020-1089`), UI (`src/features/shadowing/components/shadowing-step.tsx:287-305`, `shadowing-step.test.tsx`). |
| Số lần "nhìn trộm" được ghi lại | đạt | Nút **Nhìn trộm (3s)** đếm ngược 3→2→1 và chống đếm đúp (`src/features/shadowing/components/shadow-text-session.tsx:483-521`, `shadow-text-session.test.tsx:421-528`), gửi `peekCount` qua `src/lib/scoring/client.ts:231-233`, validate `0..100` và lưu `speech_attempt.raw.peekCount` (`src/app/api/speech-assess/route.ts:210-219`, `543-545`, `route.test.ts:1091-1180`). |
| Shadow cả bài lưu thành một bản ghi; điểm so sánh với lần đầu tiên và lần tốt nhất | đạt | `ShadowFullSession` chạy liền cả bài ở 1× (`src/features/shadowing/components/shadow-full-session.tsx`, `shadow-full-session.test.tsx`), `POST /api/speech-assess` lưu 1 bản ghi `mode='shadow_passage'` với giới hạn 180s/6MB và trả `shadowFullComparison` (`src/app/api/speech-assess/route.ts:599-656`, `route.test.ts:1182-1290`), tải lịch sử qua `getLearnLesson()` (`src/features/player/data.ts:231-237`). |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (`node scripts/agents/verify.mjs`) |
| types | đạt (`node scripts/agents/verify.mjs`) |
| test | đạt (`node scripts/agents/verify.mjs` + `npm run db:check` gồm pgTAP `20_shadow_blind_gate.test.sql`) |
| build | đạt (`node scripts/agents/verify.mjs`) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | minor | `src/app/(app)/settings/shadow-settings-card.tsx:70` | Nút `role="switch"` gắn `focus-visible:outline-none` làm mất viền focus cam chuẩn. | Bỏ `focus-visible:outline-none`. | điều phối viên | đã sửa |
| 2 | minor | `src/features/shadowing/components/shadow-text-session.tsx:587-631` | `repeatCurrent()`, `upgradeSpeedAndPrepare()`, `nextPassageOrSummary()` chưa reset `peekCount: 0`. | Bổ sung `peekCount: 0` khi quay lại `ready`/`summary`. | điều phối viên | đã sửa |
| 3 | minor | `src/lib/scoring/wav.test.ts`, `src/lib/scoring/azure.ts:360` | Bổ sung test trực tiếp `getModeAudioLimits("shadow_passage")` trong `wav.test.ts`; thông báo timeout ở `azure.ts` ghi cứng `(8 giây)`. | Thêm unit test trong `wav.test.ts` và tính số giây động từ `timeoutMs`. | điều phối viên | đã sửa |
| 4 | nit | `src/features/shadowing/components/shadow-full-session.tsx` | Nhánh transition cho reduced-motion lặp lại. | Bỏ qua / để sau. | điều phối viên | hoãn |

Mốc diff của vòng này: `origin/main..832dbc7` (và commit sửa 3 mục minor).

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/settings` (`ShadowSettingsCard`) | kiểm tĩnh | kiểm tĩnh | kiểm tĩnh | Responsive `max-w-xl`, vùng chạm `min-h-11 min-w-11`, đã khôi phục `:focus-visible`. |
| `/lesson/[slug]/learn` · `ShadowingStep` + `ShadowTextSession (blind)` + `ShadowFullSession` | kiểm tĩnh | kiểm tĩnh | kiểm tĩnh | Xác minh qua Vitest SSR (`shadowing-step.test.tsx`, `shadow-text-session.test.tsx`, `shadow-full-session.test.tsx`). |
