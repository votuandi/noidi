---
id: E05-US03
verdict: changes-requested
round: 1
reviewer: story-reviewer
updated: 2026-12-20
---

# Review · E05-US03 · vòng 1

## Tóm tắt

Cài đặt đáp ứng đầy đủ cả 4 tiêu chí chấp nhận (chia đoạn 15–30 s theo câu + trang admin **Xem đoạn shadow**, ghi âm liên tục cả đoạn + tách kết quả theo từng câu, khóa khi đang dùng loa, tăng dần tốc độ `0.75× → 0.9× → 1×`), kiểm tra bảo mật ở `/api/speech-assess` và server action `saveShadowPassages` chặt chẽ. Tuy nhiên còn 2 lỗi mức `major` trong `ShadowTextSession` (nút **Chấm lại** hiện ra nhưng bấm không tác dụng khi lỗi không có bản ghi WAV; và `useEffect` khởi tạo controller phụ thuộc `speakerLocked`/`micCheckedGood` làm reset phiên cùng việc thiếu `AbortSignal` cho request chấm) cần sửa trước khi duyệt.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Bài được chia thành đoạn 15–30 giây theo ranh giới câu; admin chỉnh được ranh giới theo câu | đạt | `src/features/shadowing/passages.ts:57-212`, `src/features/shadowing/passages.test.ts`, `src/app/admin/lessons/[slug]/shadow-passages/actions.ts`, `actions.test.ts`, `src/features/admin/components/shadow-passages-editor.tsx`, `shadow-passages-editor.test.tsx`, `pipeline/src/noidi_pipeline/lesson/package.py:15-36`, `pipeline/tests/test_lesson_package.py:55-85` |
| Ghi âm liên tục cả đoạn, gửi chấm với văn bản tham chiếu của đoạn; hiển thị kết quả theo từng câu | đạt | `src/features/shadowing/components/shadow-text-session.tsx:210-385,1196-1244`, `src/features/shadowing/passages.ts:241-334`, `src/app/api/speech-assess/route.ts:171-618`, `route.test.ts:825-1056`, `shadow-text-session.test.tsx:180-251` |
| Không cho bắt đầu khi kiểm tra ở E05-US01 báo "Đang dùng loa" | đạt | `src/features/shadowing/components/shadowing-step.tsx:48,66-69,189-215`, `src/features/shadowing/components/shadow-text-session.tsx:332,764-770,823-843`, `shadow-text-session.test.tsx:136-178` |
| Có thể tăng dần tốc độ sau mỗi lần đạt ngưỡng: 0.75× → 0.9× → 1× | đạt | `src/features/shadowing/passages.ts:336-343`, `passages.test.ts:292-304`, `src/features/shadowing/components/shadow-text-session.tsx:409-420,948-981,1164-1174`, `shadow-text-session.test.tsx:223-250` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (theo `implement-report.md` — `node scripts/agents/verify.mjs`) |
| types | đạt (theo `implement-report.md` — `node scripts/agents/verify.mjs types`) |
| test | đạt — 811 tests: 801 passed, 10 skipped (theo `implement-report.md`) |
| build | đạt (theo `implement-report.md` — `node scripts/agents/verify.mjs build`) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/shadowing/components/shadow-text-session.tsx:362-398,1054-1068` | Khi `recorder.start()`, `audio.playFrom()`, hoặc `recorder.stop()` lỗi, `phase` chuyển sang `"error"` với `pendingWav === null`, nhưng UI vẫn luôn hiển thị nút **Chấm lại** (`retryScore()`). Bấm nút này không có tác dụng vì `if (!passage || !pendingWav) return;`. | Thêm `canRetryScore: boolean` vào `ShadowTextState` (chỉ `true` khi `pendingWav !== null`) và chỉ render action **Chấm lại** khi `sessionState.canRetryScore` là `true`. | implementer | chưa sửa |
| 2 | major | `src/features/shadowing/components/shadow-text-session.tsx:214-230,649-715` | (a) `useEffect` khởi tạo `createShadowTextController` phụ thuộc `speakerLocked` và `micCheckedGood`, nên khi thiết bị âm thanh đổi (`devicechange`), controller bị `dispose()` và tạo lại từ đầu làm mất toàn bộ `practicedScores`, `maxPassedSpeed`, `prevMetricsByPassage`, `passageIndex`, `speed`. (b) Nếu `listeningNoScore` đang bật lúc `speakerLocked` chuyển `true`, audio bị `pause()` nhưng không gọi `setListeningNoScore(false)` khiến vòng `rAF` chạy vô hạn. (c) `scoreWav` không truyền `AbortSignal` cho `adapter.assess()`, nên khi hủy/đổi đoạn/unmount lúc đang `scoring`, request `/api/speech-assess` vẫn giữ khóa in-flight tới 15 s (dễ gây lỗi 429 `rate_limited` cho lượt tiếp theo). | Truyền `speakerLocked` qua ref hoặc phương thức `setSpeakerLocked` trên controller (bỏ `speakerLocked`/`micCheckedGood` khỏi dependency khởi tạo controller); gọi `setListeningNoScore(false)` khi `speakerLocked` thành `true`; tạo `AbortController` cho mỗi lượt `scoreWav`, truyền `signal` vào `adapter.assess()` và `abort()` trong `stopHardware()`/`cancel()`/`dispose()`. | implementer | chưa sửa |
| 3 | minor | `src/app/admin/lessons/[slug]/shadow-passages/page.tsx:66` | `ShadowPassagesEditor` dùng `key={`${slug}:${result.source}:${result.base}`}`. Khi lưu thành công nguồn `db`, server action gọi `refresh()` làm `result.base` tăng version mới, khiến React remount component và xóa ngay thông báo `feedback` (`"Đã lưu ranh giới đoạn shadow (phiên bản v…)"`). | Đổi `key` thành `${slug}:${result.source}` (giống `TranscriptEditor` ở `preview/page.tsx:26`), vì `ShadowPassagesEditor` đã tự cập nhật `currentBase` và `savedSignature` sau khi lưu. | implementer | chưa sửa |
| 4 | minor | `src/features/shadowing/components/shadow-text-session.tsx:718-752` | Vòng `requestAnimationFrame` gọi `setActiveTimeMs(nowMs)` ở mọi khung hình (~60 fps), gây re-render toàn bộ `ShadowTextSession` và toàn bộ transcript mỗi khung hình (trái mục 6 checklist hiệu năng). | Theo dõi `(activeSegId, activeWordIndex)` và `progressPct` qua ref, chỉ `setState` khi từ đang đọc hoặc phần trăm tiến độ thực sự đổi. | implementer | chưa sửa |
| 5 | minor | `src/features/shadowing/components/shadow-text-session.test.tsx`, `packages/lesson-schema/fixtures/` | (a) Chưa có unit test hủy giữa lúc đang `shadowing` và `dispose()` lúc đang `scoring` (Trọng tâm review #3). (b) Đã sửa `packages/lesson-schema/lesson.schema.json` nhưng chưa thêm fixture đúng/sai cho `shadowPassages` trong `packages/lesson-schema/fixtures/` theo `docs/context/conventions.md`. | Bổ sung 2 test case trong `shadow-text-session.test.tsx` (hủy giữa `shadowing`, `dispose()` hủy `AbortSignal` lúc `scoring`) và thêm fixture cho `shadowPassages`. | implementer | chưa sửa |
| 6 | nit | `src/lib/scoring/client.ts:371` | Thông báo fallback cho status 504 vẫn ghi cứng `(8 giây)` trong khi dòng 288 và 305 đã dùng `${timeoutSeconds} giây`. | Đổi thành `Quá thời gian chấm phát âm (${timeoutSeconds} giây)...` cho nhất quán với chế độ `shadow_text` (15 giây). | implementer | chưa sửa |

Mốc diff của vòng này: `origin/main...HEAD` (PR #42, nhánh `story/e05-us03-shadow-co-chu-dong-thoi`).

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| Admin · Bài hệ thống (`/admin/lessons/system/[slug]`) | đạt | đạt | đạt | Có nút **Xem đoạn shadow** (`tone="mist"`), 0 tràn ngang, vùng chạm ≥ 44 px (theo `implement-report.md`) |
| Admin · Xem đoạn shadow (`/admin/lessons/[slug]/shadow-passages`) | đạt | đạt | đạt | Bố cục, nút dịch ranh giới ≥ 44 px, cảnh báo `< 15 s` / `> 30 s`; lưu ý phát hiện #3 làm thông báo sau khi lưu DB bị mất khi `refresh()` remount |
| Người học · Bước Shadowing (`ShadowingStep`) | đạt | đạt | đạt | Mở nút **Bắt đầu luyện** cho `Shadow có chữ`, khóa khi `speaker` |
| Người học · Chế độ Shadow có chữ (`ShadowTextSession`) | đạt | đạt | đạt | Đạt layout & A11y; lưu ý phát hiện #1 (nút Chấm lại khi lỗi mic/audio) và #2 (reset state khi đổi trạng thái micro) |
