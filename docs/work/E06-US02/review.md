---
id: E06-US02
verdict: approved
round: 1
reviewer: reviewer
updated: 2026-12-19
---

# Review · E06-US02 · vòng 1

## Tóm tắt

Đạt — toàn bộ 5 tiêu chí chấp nhận, 5 tình huống trong Trọng tâm review, RLS/validation ngưỡng màu ở cả server action lẫn Postgres, và `lint`/`types`/`test` đều đạt. Không có phát hiện mức `blocker` hoặc `major`; chỉ có 3 điểm `minor` (xử lý biên khi xóa trắng toàn bộ 8 ô ngưỡng cùng lúc, vòng đời `<audio>` trong `PronunciationFeedback`, và file cũ `repeat-word-list.tsx` không còn được dùng) cùng 1 `nit` nhỏ về trùng hằng số mặc định client/server.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Ba màu: tốt, cần chỉnh, sai; từ bị bỏ sót gạch chân đứt, từ thừa hiện mờ | đạt | `classifyWordByThreshold` (`src/features/scoring/feedback.ts:127-135`), `WORD_CHIP_CLASS` (`src/features/scoring/components/pronunciation-feedback.tsx:76-83`); test `src/features/scoring/feedback.test.ts` (8/8) và `src/features/scoring/components/pronunciation-feedback.test.tsx` (3/3) |
| Ngưỡng màu theo trình độ, cấu hình được trong admin (mặc định 80 và 60; A2 dùng 70 và 50) | đạt | `db/migrations/20261219193000_speech_color_thresholds.sql:1-42`, `src/lib/scoring/thresholds.ts:15-141`, `saveSpeechSettingsAction` (`src/app/admin/settings/ai/actions.ts:292-375`), `SpeechSettingsSection` (`src/features/admin/components/ai-settings-client.tsx:577-651`), `getLearnLesson` (`src/features/player/data.ts:124-147`); test `src/lib/scoring/thresholds.test.ts` (7/7), `src/app/admin/settings/ai/actions.test.ts` (12/12), `db/tests/16_speech_scoring.test.sql` (24/24 theo báo cáo) |
| Không chỉ dựa vào màu: có biểu tượng hoặc nhãn cho người mù màu | đạt | `WordStatusIcon`, `PhonemeStatusIcon`, nhãn `.sr-only` trên mọi chip từ và âm vị (`src/features/scoring/components/pronunciation-feedback.tsx:49-74, 286-290, 349-358`); test `pronunciation-feedback.test.tsx` |
| Mỗi câu chỉ nêu tối đa 2 lỗi ưu tiên, theo thứ tự: thiếu từ → thiếu âm cuối → sai âm → trọng âm | đạt | `selectPriorityErrors` (`src/features/scoring/feedback.ts:169-280`), khối `priorityErrors` (`src/features/scoring/components/pronunciation-feedback.tsx:403-431`); test `src/features/scoring/feedback.test.ts` |
| Hiện chênh lệch so với lần thử trước của cùng câu (ví dụ +12) | đạt | `formatScoreDelta` (`src/features/scoring/feedback.ts:282-298`), nạp `previousSpeechScores` từ `public.speech_attempt` (`src/features/player/data.ts:217-255`), cập nhật `previousScores`/`lastAttemptPreviousScore` (`src/features/shadowing/components/repeat-session.tsx:159-160, 268-277`) và `previousScoresByText` (`src/app/dev/scoring/scoring-dev-client.tsx:108-109, 284-286`); test `feedback.test.ts`, `repeat-session.test.tsx` (9/9), `pronunciation-feedback.test.tsx` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT (`node scripts/agents/verify.mjs lint types test`) |
| types | ĐẠT (`node scripts/agents/verify.mjs lint types test`) |
| test | ĐẠT (`node scripts/agents/verify.mjs lint types test` — 88/88 file) |
| build | ĐẠT (theo `implement-report.md`, chưa chạy lại trong phiên review) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | minor | `src/app/admin/settings/ai/actions.ts:292-304` | `hasThresholdInput` kiểm `goodVal !== "" \|\| warnVal !== ""`, nên nếu admin xóa trắng toàn bộ 8 ô ngưỡng trên UI rồi bấm Lưu thì action coi như không gửi ngưỡng và âm thầm lưu lại giá trị cũ thay vì báo lỗi bỏ trống. | Dùng `formData.has(goodField) \|\| formData.has(warnField)` để phân biệt request cũ không có trường ngưỡng với form admin cố tình bỏ trống toàn bộ 8 ô. | implementer | đã sửa |
| 2 | minor | `src/features/scoring/components/pronunciation-feedback.tsx:177-183, 210-215` | (a) `<audio>` được render có điều kiện theo `referenceAudioUrl`/`userAudioUrl`: nếu prop ban đầu là `null` rồi mới có URL sau đó, `useEffect` trong `useClipPlayer` không chạy lại nên không gắn listener `ended`/`timeupdate`/`error`. (b) Khi `result` thay đổi trong lúc audio đang phát, chưa gọi `refPlayer.stop()`/`userPlayer.stop()`. (c) `canPlayUser` chưa chặn rõ `selectedWord.errorType !== "omission"` phòng trường hợp provider trả timestamp cho từ bỏ sót. | Luôn render 2 thẻ `<audio>` với `src={url ?? undefined}`, thêm guard `selectedWord.errorType !== "omission"` cho `canPlayUser`, và dừng 2 player khi `result` đổi. | implementer | đã sửa |
| 3 | minor | `src/features/shadowing/components/repeat-word-list.tsx:42` | File `RepeatWordList` (với ngưỡng cứng 80/60) không còn được import ở đâu sau khi `RepeatSession` chuyển sang `PronunciationFeedback` (code chết). | Xóa `src/features/shadowing/components/repeat-word-list.tsx` nếu không còn nhu cầu giữ lại. | implementer | đã sửa |
| 4 | nit | `src/features/scoring/feedback.ts:14-19` | Hằng số `CLIENT_DEFAULT_SPEECH_THRESHOLDS` lặp lại `DEFAULT_SPEECH_COLOR_THRESHOLDS` trong `src/lib/scoring/thresholds.ts` (Ruling 1) để tránh kéo `pg` vào client bundle. | Sau này có thể tách `getActiveSpeechThresholds()` sang file server riêng (`"server-only"`) để dùng một nguồn hằng số duy nhất. | implementer | hoãn (nit) |

Mốc diff của vòng này: `5a137e6..73196b1`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/admin/settings/ai` (khối Chấm phát âm → Ngưỡng màu theo trình độ) | đạt (theo báo cáo) | đạt (theo báo cáo) | đạt (theo báo cáo) | 1 cột ở 375 px, 2 cột ở 768/1280 px, lưu và chặn ngưỡng sai đúng, 0 lỗi console/network |
| `/dev/scoring` (`PronunciationFeedback`) | đạt (theo báo cáo) | đạt (theo báo cáo) | đạt (theo báo cáo) | Đủ 5 trạng thái từ, đổi ngưỡng A2 đổi màu ngay, badge `+12`, thẻ chi tiết IPA/âm vị + Escape, tối đa 2 lỗi ưu tiên, vùng chạm ≥ 44 px |
