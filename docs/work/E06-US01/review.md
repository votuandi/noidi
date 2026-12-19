---
id: E06-US01
verdict: approved
round: 2
reviewer: story-reviewer
updated: 2026-12-19
---

# Review · E06-US01 · vòng 2

## Tóm tắt

Đạt duyệt (`approved`). Toàn bộ 5 phát hiện từ vòng 1 (gồm 1 `blocker`, 3 `minor`, 1 `nit`) đã được khắc phục đầy đủ, không phát sinh lỗi mới:
- **Blocker #1 đã vá triệt để:** `parseWavInfo()` kiểm tra chặt `riffSize === bytes.byteLength - 8`, duyệt hết mọi chunk đến cuối buffer (không `break` sớm), xác thực `chunkId` 4 ký tự ASCII in được, chặn trùng chunk `data`, làm tròn lên `audioSeconds = Math.max(0.01, Math.ceil(exactSeconds * 100) / 100)`; đồng thời `AzurePronunciationAdapter` đóng gói lại bản WAV 44-byte chuẩn bằng `rebuildCleanWav16kMono()` trước khi gửi Azure, kèm unit test chống giả header trong `wav.test.ts`.
- **Các điểm `minor` và `nit` (#2–#5) đã hoàn tất:** xóa `stsTokenCache` khi Azure trả `401` và redact cả `apiKey` lẫn `stsToken`; khóa chuyển tab khi đang ghi âm và nâng vùng chạm lên `min-h-11` trên `/dev/scoring`; fallback `new AudioContextCtor()` khi trình duyệt từ chối ép `sampleRate`; bổ sung `quota.exceeded ||` ở `/api/speech-assess`.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Interface `assess(audio, referenceText, locale)` trả điểm tổng, chính xác, trôi chảy, đầy đủ, ngữ điệu, danh sách từ (điểm, sai/thiếu/thừa, thời điểm ms) và âm vị với điểm | đạt | `src/lib/scoring/types.ts:47-55`, `src/lib/scoring/azure.ts:89-160`, `src/lib/scoring/fake.ts:87-193`, `src/lib/scoring/client.ts:241-354`; unit test `azure.test.ts`, `fake.test.ts`, `client.test.ts` |
| Ký hiệu âm vị của nhà cung cấp được chuyển về IPA | đạt | `src/lib/scoring/phonemes.ts:57-68`, `src/lib/scoring/azure.ts:132, 287`; unit test `phonemes.test.ts`, `azure.test.ts` |
| Token sống tối đa 10 phút; khóa API không bao giờ xuống trình duyệt | đạt | `src/lib/scoring/token.ts:4, 34-37`, `src/app/api/speech-token/route.ts:74-99`, `src/lib/scoring/azure.ts:27-30`; unit test `token.test.ts`, `speech-token/route.test.ts`, `azure.test.ts` |
| Mất mạng hoặc quá 8 giây: báo lỗi thân thiện, nút "Chấm lại" dùng lại bản ghi vừa thu | đạt | `src/lib/scoring/azure.ts:13, 336-354`, `src/lib/scoring/client.ts:10, 250-285, 315-322`, `src/app/dev/scoring/scoring-dev-client.tsx:562-580`; unit test `azure.test.ts`, `client.test.ts`, `speech-assess/route.test.ts` |
| Đếm số giây audio mỗi người/ngày; vượt giới hạn tạm dừng chấm, vẫn nghe và ghi được; đếm và chặn ở server, client không tự vượt được | đạt | RLS `db/migrations/20261219160000_speech_scoring.sql:25-31`, `db/tests/16_speech_scoring.test.sql:70-108`, in-flight lock + kiểm quota `src/app/api/speech-assess/route.ts:24, 125, 146-150`, kiểm WAV chặt + `rebuildCleanWav16kMono` `src/lib/scoring/wav.ts:59-187`, `src/lib/scoring/azure.ts:302-312`; unit test `wav.test.ts:69-94` |
| Admin `/admin/settings/ai` phần Chấm phát âm + `/admin/dashboard` thêm 3 thẻ thống kê | đạt | `src/app/admin/settings/ai/actions.ts:249-344`, `src/features/admin/components/ai-settings-client.tsx:405-524`, `src/features/admin/data.ts:47-81`, `src/app/admin/dashboard/page.tsx:42-81`; unit test `actions.test.ts`, `ai-settings.test.ts`, pgTAP `16_speech_scoring.test.sql`, UI check 375/768/1280 px |
| Trang dev ghi được 40 bản `sNN-correct\|error.wav` vào `spikes/pronunciation/recordings/raw/` (phần ghi giọng thật & kiểm `labels.json` chốt ADR 0002 làm tay sau PR) | đạt | `src/app/dev/scoring/page.tsx:15-63`, `src/app/dev/scoring/scoring-dev-client.tsx:669-907`, `src/app/api/dev/spike-recording/route.ts:1-102`; unit test `spike-recording/route.test.ts` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt |
| types | đạt |
| test | đạt |
| build | đạt (vòng 1) |
| db (`db:reset`, `db:types`, `verify.mjs db`) | đạt (vòng 1) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | blocker | `src/lib/scoring/wav.ts:74-126`, `src/lib/scoring/azure.ts:294-309` | **Vượt rào quota bằng WAV giả header (Trọng tâm review #5):** `parseWavInfo()` dừng (`break`) ngay khi gặp chunk `data`, chỉ kiểm `chunkSize > remaining` mà không kiểm tra dữ liệu thừa phía sau `data` chunk, đồng thời `Math.round(exactSeconds * 100) / 100` làm tròn `audioSeconds` về `0` khi `dataBytes < 160`. | Duyệt hết chunk đến cuối buffer, kiểm `riffSize`, kiểm `chunkId` ASCII in được, làm tròn lên `audioSeconds >= 0.01`, đóng gói lại WAV 44-byte chuẩn bằng `rebuildCleanWav16kMono()`, thêm unit test. | điều phối viên | đã sửa |
| 2 | minor | `src/lib/scoring/azure.ts:238-315` | Chưa xóa `stsTokenCache` khi Azure STT trả `401` và chưa redact `stsToken` khỏi chuỗi lỗi. | Xóa `stsTokenCache.delete(cacheKey)` khi `401` và redact cả `stsToken`. | điều phối viên | đã sửa |
| 3 | minor | `src/app/dev/scoring/scoring-dev-client.tsx:417-436, 462, 754, 762, 874, 888` | Có thể chuyển tab khi đang ghi âm; vài nút/select dùng `min-h-10` (< 44 px). | Khóa chuyển tab khi `isRecording`; nâng `min-h-10` → `min-h-11`. | điều phối viên | đã sửa |
| 4 | minor | `src/features/scoring/recorder.ts:107` | `new AudioContextCtor({ sampleRate: 16000 })` có thể ném `NotSupportedError` trên một số thiết bị. | Bọc `try/catch` fallback `new AudioContextCtor()`. | điều phối viên | đã sửa |
| 5 | nit | `src/app/api/speech-assess/route.ts:146` | Kiểm tra quota chưa kèm `quota.exceeded \|\|` phòng vệ theo chiều sâu. | Thêm `quota.exceeded \|\|`. | điều phối viên | đã sửa |

Mốc diff của vòng này: `e666d06662d39edbca20368d04b79dd14049db21..HEAD` (nhánh `story/e06-us01-cham-diem-cau-qua-lop-adapter`, PR #35).

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/admin/settings/ai` | đạt | đạt | đạt | Đủ khối Chấm phát âm, lưu `azure` ↔ `fake` giữ đúng state `<select>`, 0 lỗi console/5xx |
| `/admin/dashboard` | đạt | đạt | đạt | Đủ 3 thẻ Chấm phát âm, 0 lỗi console/5xx |
| `/dev/scoring` | đạt | đạt | đạt | Đã hết tràn ngang ở 375 px, hết nhãn `null:` ở tab 40 bản Spike; vòng 2 đã khóa đổi tab khi đang ghi và nâng đủ `min-h-11` |
