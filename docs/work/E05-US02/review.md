---
id: E05-US02
verdict: approved
round: 2
reviewer: claude
updated: 2026-12-19
---

# Review · E05-US02 · vòng 2

## Tóm tắt

Toàn bộ 8 phát hiện từ vòng 1 (6 `major`, 1 `minor`, 1 `nit`) đã được sửa đúng, gọn và có kiểm thử tự động chứng minh (bao gồm 8 ca kiểm thử cho `RepeatSession`/`createRepeatController`, ca phòng ồn cho VAD, ca HTTP 429 `rate_limited`, ca lỗi DB `speech_attempt`, và 3 fixture schema `tests.shadow`). Không phát hiện lỗi mới hay hồi quy sau vòng sửa. Đạt điều kiện để duyệt (`approved`).

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Luồng rảnh tay mặc định bật; tắt được để bấm ghi/dừng thủ công | đạt | `src/features/shadowing/components/repeat-session.tsx:142,380-390,715-730`; `src/features/shadowing/components/repeat-session.test.tsx:143-166`; kiểm tra UI Playwright trong `implement-report.md` |
| Phát hiện giọng nói (VAD) chạy trên trình duyệt; cắt khoảng lặng hai đầu trước khi gửi chấm | đạt | `src/features/shadowing/vad.ts:68-184`, `src/features/shadowing/vad-recorder.ts:142-158,199-325`, `src/features/shadowing/vad.test.ts:122-136` (pass) |
| Câu dài trên 12 từ được chia thành cụm ý, luyện từng cụm rồi cả câu | đạt | `src/features/shadowing/chunks.ts:110-184`, `src/features/shadowing/chunks.test.ts` (5 ca kiểm thử pass) |
| Mỗi câu thử tối đa 5 lần mỗi phiên; lưu mọi `speech_attempt` | đạt | Server: `src/app/api/speech-assess/route.ts:207-249,336-420` + `route.test.ts` (pass); UI/state: `repeat-session.tsx:39,236,437,453,772-995` + `repeat-session.test.tsx:365-393` (pass) |
| Có nút nghe lại câu gốc ở tốc độ 0.75× trước khi nói | đạt | `src/features/shadowing/components/repeat-session.tsx:396-435,818-830`, `src/features/vocab/use-clip-player.ts:11-116`, `repeat-session.test.tsx:168-226,395-403` (pass) |
| Kỳ vọng & Admin: xếp hàng nghe sót + trọng tâm đúng thứ tự admin; preview chấm thật không lưu `speech_attempt` | đạt | `pipeline/src/noidi_pipeline/lesson/tests_workflow.py`, `package.py`, `test_lesson_tests_workflow.py`, `test_lesson_package.py`; `packages/lesson-schema/fixtures/{valid/mcq-co-giai-thich.json,invalid/shadow-*.json}`; `src/features/admin/components/tests-editor.tsx:221-282`; `src/features/shadowing/queue.ts` + `queue.test.ts`; `src/app/api/speech-assess/route.test.ts` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (theo `implement-report.md` chạy `node scripts/agents/verify.mjs`) |
| types | đạt (`node scripts/agents/verify.mjs types test schema`) |
| test | đạt (`node scripts/agents/verify.mjs types test schema`) |
| build | đạt (theo `implement-report.md` chạy `node scripts/agents/verify.mjs`) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/shadowing/components/repeat-session.tsx:379-393` | `handleReplay` (bấm **Nghe lại** hoặc **Nghe 0.75×**) tăng `sessionGenRef.current++` nhưng không gọi `abortRef.current?.abort()` và không cập nhật `phase`. Nếu người học bấm khi đang ở `playing`, `cue`, `recording`, hoặc `scoring`, callback cũ bị vô hiệu nhưng `phase` kẹt vĩnh viễn ở trạng thái đó (kẹt `"Đang phát câu mẫu…"`, `"Đang chấm phát âm…"` với nút `Câu tiếp` bị khóa, hoặc kẹt `"Đến lượt bạn — đang nghe…"` dù micro đã bị hủy). Trực tiếp vi phạm Trọng tâm review #2. | Trong `handleReplay`, gọi `abortRef.current?.abort()`, `vadRecorderRef.current?.cancel()`, `setLevel(0)`; nếu `phase` thuộc `"playing" \| "cue" \| "recording" \| "scoring"` thì chuyển về `"idle"` (hoặc `"playing"` với `onEnded` đưa về `"idle"`). | implementer | đã sửa |
| 2 | major | `src/features/shadowing/vad-recorder.ts:122-148` | `finalize()` gọi `trimSilence(samples, sampleRate)` với ngưỡng cố định `0.015` ngay cả khi VAD đã dừng với `stopReason === "no_speech"`, và không truyền ngưỡng đã hiệu chỉnh từ `tracker`. Ở môi trường hơi ồn (RMS ≥ 0.015), khi người học giữ im lặng hoàn toàn, `trimSilence` vẫn trả `hadSpeech: true` và gửi toàn bộ bản ghi tiếng ồn nền lên `/api/speech-assess` (trừ quota và tính vào 5 lần thử). Vi phạm AC2 và Trọng tâm review #3. | Nếu `stopReason === "no_speech"`, trả ngay `{ hadSpeech: false, stopReason: "no_speech", ... }` không chạy `trimSilence`. Đồng thời expose `getThreshold()` từ `createVadTracker` và truyền vào `trimSilence(samples, sampleRate, { threshold })`. | implementer | đã sửa |
| 3 | major | `src/features/shadowing/vad-recorder.ts:171-249` | Race condition khi `cancel()` được gọi trong lúc `start()` đang `await` (`getUserMedia`, `audioCtx.resume`, `audioWorklet.addModule`): `cleanup()` chạy trước khi `stream` được gán, sau đó `start()` tiếp tục gắn `stream` và bật `recording = true`, làm rò rỉ `MediaStream`/`AudioContext` chạy ngầm ngay cả khi đã đổi tab hoặc unmount. Vi phạm checklist §2 và Trọng tâm review #2. | Thêm biến đếm `startGen` (tăng trong `start()` và `cancel()`/`cleanup()`). Sau mỗi `await` trong `start()`, nếu `gen !== startGen` thì dừng ngay `stream` vừa nhận, đóng `audioCtx`, thu hồi `workletUrl` và thoát mà không set `recording = true`. | implementer | đã sửa |
| 4 | major | `src/lib/scoring/client.ts:326-333`, `src/features/shadowing/components/repeat-session.tsx:249-253` | `POST /api/speech-assess` trả HTTP `429` cho cả `code: "quota_exceeded"` lẫn `code: "rate_limited"` (khóa in-flight khi có 2 request trùng user), nhưng `client.ts` chuyển mọi `429` thành `ScoringError("quota_exceeded")`. Nếu dính `rate_limited` tạm thời (ví dụ gửi lại ngay sau khi hủy request cũ), `RepeatSession` bật `quotaExceeded = true` khóa chấm cả phiên và làm mất nút **Chấm lại**. | Trong `client.ts`, chỉ ném `ScoringError("quota_exceeded", ...)` khi `body?.code !== "rate_limited"`; nếu `body?.code === "rate_limited"` thì ném `ScoringError("provider_error", body.message, { status: 429 })` để người học giữ được WAV và bấm **Chấm lại** sau vài giây. Bổ sung unit test trong `client.test.ts`. | implementer | đã sửa |
| 5 | major | `src/features/shadowing/components/repeat-session.tsx:314-340`, `src/features/vocab/use-clip-player.ts:39` | `startItemCycle` đặt `phase = "playing"` nhưng `useClipPlayer.play()` khi `element.play()` thất bại (lỗi mạng hoặc trình duyệt chặn autoplay) chỉ gọi `stop()` và `setError(true)` mà không gọi `onEnded`; `RepeatSession` cũng không hiển thị `clip.error` hay thoát khỏi `phase = "playing"`, khiến giao diện rảnh tay kẹt vĩnh viễn ở `"Đang phát câu mẫu…"`. | Thêm callback `onError?: () => void` vào `useClipPlayer.play()` (hoặc phản ứng theo `clip.error` trong `RepeatSession`) để khi lỗi phát audio thì chuyển `phase` sang `"error"` kèm thông báo rõ và nút thử lại / ghi âm. | implementer | đã sửa |
| 6 | major | `src/features/shadowing/components/repeat-session.tsx` | Thiếu kiểm thử tự động (Vitest component/state test hoặc E2E) cho `RepeatSession` để chứng minh các ca trong Trọng tâm review #2, #3, #4 và AC1/AC4/AC5: hủy đếm ngược + dừng audio/mic khi unmount/`visibilitychange`/bấm **Nghe 0.75×**, im lặng hoàn toàn không gọi `assess`, lỗi mạng/timeout giữ WAV để **Chấm lại**, hết hạn mức vẫn nghe/ghi được, và chặn ở 5 lần thử. | Bổ sung `src/features/shadowing/components/repeat-session.test.tsx` (mock `useClipPlayer`, `createVadRecorder`, `playTurnCue`, `createClientScoringAdapter`) kiểm thử đầy đủ các chuyển trạng thái và cleanup trên. | implementer | đã sửa |
| 7 | minor | `src/app/api/speech-assess/route.ts:341-375` | Câu lệnh `insert into public.speech_attempt` nằm chung khối `try/catch` với `adapter.assess(...)`. Nếu lỗi DB xảy ra sau khi đã ghi `recordSpeechUsage(..., status: "ok")`, khối `catch` sẽ ghi `recordSpeechUsage` lần thứ hai với `status: "upstream_error"`. | Tách `insert into public.speech_attempt` ra ngoài khối `try/catch` của `adapter.assess`, trả `500` gọn nếu lưu DB thất bại mà không ghi đè/nhân đôi `speech_usage_log`. | implementer | đã sửa |
| 8 | nit | `packages/lesson-schema/fixtures/` | Đã thêm `tests.shadow` vào `lesson.schema.json` nhưng chưa thêm fixture minh họa (hợp lệ/không hợp lệ) trong `packages/lesson-schema/fixtures/` theo `docs/context/conventions.md`. | Bổ sung trường `tests.shadow` vào một fixture hợp lệ (hoặc thêm fixture kiểm tra `uniqueItems` / `SegmentId`). | implementer | đã sửa |

Mốc diff của vòng này: `67cd0e4..b9423f8`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `RepeatSession` (`/lesson/standup-delay-b1/learn`) | đạt (theo `implement-report.md`: `scrollWidth 375/375`, chạm ≥ 44 px) | đạt (`768/768`) | đạt (`1280/1280`) | Đã có test tự động cho tương tác **Nghe 0.75×** giữa `playing`/`recording`/`scoring` và lỗi phát audio `onError` trong `repeat-session.test.tsx`. |
