---
id: E05-US03
verdict: approved
round: 2
reviewer: story-reviewer
updated: 2026-12-20
---

# Review · E05-US03 · vòng 2

## Tóm tắt

Cả 6/6 phát hiện từ vòng 1 (2 major, 3 minor, 1 nit) đều đã được sửa đầy đủ và sạch sẽ, không phát sinh lỗi mới. `ShadowTextSession` đã tách `canRetryScore`, giữ nguyên tiến độ phiên khi `speakerLocked`/`micCheckedGood` đổi, dừng vòng `rAF` ngay khi khóa loa, hủy `AbortSignal` cho request chấm đang chạy, tối ưu re-render theo từ/tiến độ, bổ sung 4 unit test + 3 fixture schema, và `node scripts/agents/verify.mjs` đạt toàn bộ. Story đạt đủ điều kiện duyệt (`approved`).

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Bài được chia thành đoạn 15–30 giây theo ranh giới câu; admin chỉnh được ranh giới theo câu | đạt | `src/features/shadowing/passages.ts:57-212`, `src/features/shadowing/passages.test.ts`, `src/app/admin/lessons/[slug]/shadow-passages/actions.ts`, `actions.test.ts`, `src/app/admin/lessons/[slug]/shadow-passages/page.tsx:65-74`, `src/features/admin/components/shadow-passages-editor.tsx`, `shadow-passages-editor.test.tsx`, `pipeline/src/noidi_pipeline/lesson/package.py:15-36`, `pipeline/tests/test_lesson_package.py:55-85`, `packages/lesson-schema/fixtures/{valid/shadow-passages-hop-le.json,invalid/shadow-passages-rong.json,invalid/shadow-passages-sai-segment-id.json}` |
| Ghi âm liên tục cả đoạn, gửi chấm với văn bản tham chiếu của đoạn; hiển thị kết quả theo từng câu | đạt | `src/features/shadowing/components/shadow-text-session.tsx:213-432,1088-1102,1233-1280`, `src/features/shadowing/passages.ts:241-334`, `src/app/api/speech-assess/route.ts:171-618`, `route.test.ts:825-1056`, `shadow-text-session.test.tsx:180-384` |
| Không cho bắt đầu khi kiểm tra ở E05-US01 báo "Đang dùng loa" | đạt | `src/features/shadowing/components/shadowing-step.tsx:48,66-69,189-215`, `src/features/shadowing/components/shadow-text-session.tsx:349-357,378,727-736,836-845,872-874`, `shadow-text-session.test.tsx:136-178,386-410` |
| Có thể tăng dần tốc độ sau mỗi lần đạt ngưỡng: 0.75× → 0.9× → 1× | đạt | `src/features/shadowing/passages.ts:336-343`, `passages.test.ts:292-304`, `src/features/shadowing/components/shadow-text-session.tsx:456-469,988-1020,1200-1211`, `shadow-text-session.test.tsx:223-250` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (`node scripts/agents/verify.mjs` theo `implement-report.md` sau sửa vòng 1) |
| types | đạt (`node scripts/agents/verify.mjs` theo `implement-report.md` sau sửa vòng 1) |
| test | đạt (`node scripts/agents/verify.mjs` — bao gồm 4 test mới trong `shadow-text-session.test.tsx` và 3 fixture schema mới) |
| build | đạt (`node scripts/agents/verify.mjs` theo `implement-report.md` sau sửa vòng 1) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/shadowing/components/shadow-text-session.tsx:84,298,320,403,416,1088-1102` | Khi `recorder.start()`, `audio.playFrom()`, hoặc `recorder.stop()` lỗi, `phase` chuyển sang `"error"` với `pendingWav === null`, nhưng UI vẫn luôn hiển thị nút **Chấm lại** (`retryScore()`). Bấm nút này không có tác dụng vì `if (!passage || !pendingWav) return;`. | Thêm `canRetryScore: boolean` vào `ShadowTextState` (chỉ `true` khi `pendingWav !== null`) và chỉ render action **Chấm lại** khi `sessionState.canRetryScore` là `true`. | implementer | đã sửa |
| 2 | major | `src/features/shadowing/components/shadow-text-session.tsx:147,204-225,349-357,724-744,872-874` | (a) `useEffect` khởi tạo `createShadowTextController` phụ thuộc `speakerLocked` và `micCheckedGood`, nên khi thiết bị âm thanh đổi (`devicechange`), controller bị `dispose()` và tạo lại từ đầu làm mất toàn bộ tiến độ phiên. (b) Nếu `listeningNoScore` đang bật lúc `speakerLocked` chuyển `true`, audio bị `pause()` nhưng không tắt `listeningNoScore` khiến vòng `rAF` chạy vô hạn. (c) `scoreWav` không truyền `AbortSignal` cho `adapter.assess()`, nên khi hủy/đổi đoạn/unmount lúc đang `scoring`, request `/api/speech-assess` vẫn giữ khóa in-flight tới 15 s. | Truyền `speakerLocked` qua `setSpeakerLocked` (bỏ `speakerLocked`/`micCheckedGood` khỏi dependency khởi tạo controller); dừng vòng `rAF` khi `speakerLocked` thành `true`; tạo `AbortController` cho mỗi lượt `scoreWav`, truyền `signal` vào `adapter.assess()` và `abort()` trong `stopHardware()`/`cancel()`/`dispose()`. | implementer | đã sửa |
| 3 | minor | `src/app/admin/lessons/[slug]/shadow-passages/page.tsx:66` | `ShadowPassagesEditor` dùng `key={`${slug}:${result.source}:${result.base}`}`. Khi lưu thành công nguồn `db`, server action gọi `refresh()` làm `result.base` tăng version mới, khiến React remount component và xóa ngay thông báo `feedback`. | Đổi `key` thành `${slug}:${result.source}` (giống `TranscriptEditor` ở `preview/page.tsx:26`). | implementer | đã sửa |
| 4 | minor | `src/features/shadowing/components/shadow-text-session.tsx:644-654,746-802` | Vòng `requestAnimationFrame` gọi `setActiveTimeMs(nowMs)` ở mọi khung hình (~60 fps), gây re-render toàn bộ `ShadowTextSession` và toàn bộ transcript mỗi khung hình. | Theo dõi `(activeSegId, activeWordIndex)` và `progressPct` qua ref, chỉ `setState` khi từ đang đọc hoặc phần trăm tiến độ thực sự đổi. | implementer | đã sửa |
| 5 | minor | `src/features/shadowing/components/shadow-text-session.test.tsx:312-410`, `packages/lesson-schema/fixtures/` | (a) Chưa có unit test hủy giữa lúc đang `shadowing` và `dispose()` lúc đang `scoring`. (b) Đã sửa `packages/lesson-schema/lesson.schema.json` nhưng chưa thêm fixture đúng/sai cho `shadowPassages`. | Bổ sung unit test hủy giữa `shadowing` + `dispose()` hủy `AbortSignal` lúc `scoring`, và thêm fixture đúng/sai cho `shadowPassages`. | implementer | đã sửa |
| 6 | nit | `src/lib/scoring/client.ts:369-375` | Thông báo fallback cho status 504 vẫn ghi cứng `(8 giây)` trong khi dòng 288 và 305 đã dùng `${timeoutSeconds} giây`. | Đổi thành `Quá thời gian chấm phát âm (${timeoutSeconds} giây)...` cho nhất quán với chế độ `shadow_text` (15 giây). | implementer | đã sửa |

Mốc diff của vòng này: `f39f7fb109de561697cc73ff1ebfc2aaa508e970..HEAD`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| Admin · Bài hệ thống (`/admin/lessons/system/[slug]`) | đạt | đạt | đạt | Có nút **Xem đoạn shadow** (`tone="mist"`), 0 tràn ngang, vùng chạm ≥ 44 px |
| Admin · Xem đoạn shadow (`/admin/lessons/[slug]/shadow-passages`) | đạt | đạt | đạt | Bố cục, nút dịch ranh giới ≥ 44 px, cảnh báo `< 15 s` / `> 30 s`; đã sửa `key` nên giữ nguyên thông báo sau khi lưu DB |
| Người học · Bước Shadowing (`ShadowingStep`) | đạt | đạt | đạt | Mở nút **Bắt đầu luyện** cho `Shadow có chữ`, khóa khi `speaker` |
| Người học · Chế độ Shadow có chữ (`ShadowTextSession`) | đạt | đạt | đạt | Đạt layout & A11y; đã sửa ẩn nút **Chấm lại** khi không có WAV và giữ tiến độ khi đổi trạng thái micro |
