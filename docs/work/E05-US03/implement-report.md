
## Lần chạy implement · 2026-12-20

### Các bước đã xong

- **Bước 1:** Thêm `shadowPassages` tùy chọn vào `packages/lesson-schema/lesson.schema.json`, sinh lại `packages/lesson-schema/src/lesson.generated.ts`, cập nhật `pipeline/src/noidi_pipeline/lesson/package.py` để đọc và xác thực `shadow-passages.json` khi đóng gói `lesson.json`, và thêm test vào `pipeline/tests/test_lesson_package.py`.
- **Bước 2:** Tạo module thuần `src/features/shadowing/passages.ts` (`autoBuildShadowPassages`, `validateShadowPassageIds`, `resolveShadowPassages`, `movePassageBoundary`, `passageDurationStatus`, `splitPassageAssessmentBySentence`, `nextRecommendedSpeed`, `formatPassageTime`) cùng unit test `src/features/shadowing/passages.test.ts`.
- **Bước 3:** Mở rộng `src/lib/scoring/types.ts`, `src/lib/scoring/client.ts` và `src/app/api/speech-assess/route.ts` hỗ trợ `mode = "shadow_text"` (max 45 s WAV, max 1.200 ký tự, timeout 15 s, xác thực `passageSegmentIds` thuộc bài `published`, lưu `speech_attempt` với `audio_path = null` và không tải lên kho recordings), cùng bộ test mới trong `src/app/api/speech-assess/route.test.ts`.
- **Bước 4:** Bổ sung copy tiếng Việt cho `shadowText` (`src/content/shadowing.ts`) và `shadowPassages` (`src/content/admin.ts`), thêm `extractShadowPassages` (`src/features/player/controls.ts`), cập nhật `getLearnLesson` (`src/features/player/data.ts`), `getPreviewLesson` và thêm `getShadowPassagesPage` (`src/features/admin/data.ts`).
- **Bước 5:** Tạo server action `saveShadowPassages` (`src/app/admin/lessons/[slug]/shadow-passages/actions.ts`), giao diện chỉnh ranh giới `ShadowPassagesEditor` (`src/features/admin/components/shadow-passages-editor.tsx`), trang `/admin/lessons/[slug]/shadow-passages/page.tsx`, gắn nút **Xem đoạn shadow** tại `/admin/lessons/system/[slug]/page.tsx` và `/admin/lessons/[slug]/page.tsx`, cùng unit tests `actions.test.ts` và `shadow-passages-editor.test.tsx`.
- **Bước 6:** Tạo `ShadowTextSession` + `createShadowTextController` (`src/features/shadowing/components/shadow-text-session.tsx`), tích hợp vào `ShadowingStep`, `LessonFlow`, `/lesson/[slug]/learn/page.tsx` và `/admin/lessons/[slug]/preview/page.tsx`, cùng unit tests `shadow-text-session.test.tsx`.

### Lệnh xác minh

- `node scripts/agents/verify.mjs schema pipeline` → ĐẠT (`schema`, `pipeline`)
- `node scripts/agents/verify.mjs test` → ĐẠT (811 tests: 801 passed, 10 skipped)
- `node scripts/agents/verify.mjs types` → ĐẠT
- `node scripts/agents/verify.mjs` (lần chạy cuối + `node scripts/agents/verify.mjs build`) → ĐẠT toàn bộ: `lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`, `build`.

### Chặn

(Không có)

### Ghi chú cho reviewer

- **Ruling:** Thêm test đóng gói `shadow-passages.json` vào file sẵn có `pipeline/tests/test_lesson_package.py` thay vì tạo `pipeline/tests/test_package.py` — `cooking.md` ghi hành động "sửa" nhưng tên file thực tế trong repo là `test_lesson_package.py` — cái giá nếu sai: gần như bằng 0, chỉ khác tên file test trong pytest.
- **Ruling:** Thêm trường tùy chọn `mode?: "repeat" | "shadow_text"` vào `AssessOptions` (`src/lib/scoring/types.ts`) để gửi `mode=shadow_text` kể cả khi `persist` không được đặt (chế độ preview admin) — giúp preview admin vẫn dùng được giới hạn 45 s / 1.200 ký tự và timeout 15 s mà không ghi `speech_attempt` — cái giá nếu sai: phải chỉnh chữ ký `AssessOptions` nếu muốn tách riêng option preview.
- **Ruling:** Không gửi `segment_id` trong payload `track("sentence_recorded", { lesson_slug, lesson_version, mode: "shadow_text", score })` và chỉ gọi `track` khi `version !== null` — `src/lib/analytics/catalog.ts` chỉ định nghĩa `{ lesson_slug, lesson_version, mode, score }` (khớp với `repeat-session.tsx`) — cái giá nếu sai: cần mở rộng `catalog.ts` nếu sau này muốn phân tích theo `segment_id` trên PostHog.
- **Ruling:** Các unit test React (`shadow-passages-editor.test.tsx`, `shadow-text-session.test.tsx`) dùng `renderToStaticMarkup` + controller thuần (giống `repeat-session.test.tsx` và `score-reports-client.test.tsx`) vì repo không cài `@testing-library/react` / `jsdom`.

## Kiểm tra UI

- **Môi trường:** `npm run dev` (cổng `8050`, đã tắt sau kiểm tra), đăng nhập tài khoản test qua Mailpit + `npm run admin:grant`, kiểm tra bằng Playwright Chromium trên 3 khổ `375 px`, `768 px`, `1280 px` (ghi chú: MCP `noidi_playwright` báo thiếu `/opt/google/chrome/chrome` trên máy, nên dùng `@playwright/test` Chromium sẵn có trong repo).
- **Ảnh chụp:** lưu tại `docs/work/E05-US03/screens/`.

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| Admin · Bài hệ thống (`/admin/lessons/system/repeat-on-call-b1`) | Đạt | Đạt | Đạt | Có nút **Xem đoạn shadow** (`tone="mist"`) trỏ `/admin/lessons/repeat-on-call-b1/shadow-passages?source=db`; 0 tràn ngang, vùng chạm ≥ 44 px |
| Admin · Xem đoạn shadow — 1 đoạn (`/admin/lessons/repeat-on-call-b1/shadow-passages?source=db`) | Đạt | Đạt | Đạt | Breadcrumb, banner nguồn DB, thẻ đoạn `0:00 – 0:28 · 28s · 7 câu`, nút Đặt lại & Lưu ranh giới đúng trạng thái disabled khi chưa sửa |
| Admin · Xem đoạn shadow — nhiều đoạn & dịch ranh giới | Đạt | Đạt | Đạt | Hiện cảnh báo mềm `< 15 s` (`AlertTriangle` + nhãn chữ), thanh ranh giới nét đứt với 2 nút **Đẩy câu cuối sang đoạn sau** / **Kéo câu đầu lên đoạn trước** (≥ 44 px); bấm dịch ranh giới cập nhật số câu/thời lượng tức thì, bật **Lưu ranh giới**, **Đặt lại tự chia** khôi phục chuẩn |
| Người học · Bước Shadowing (`/admin/lessons/repeat-on-call-b1/preview?source=db` → Shadowing) | Đạt | Đạt | Đạt | Thẻ **Shadow có chữ** hiện nút **Bắt đầu luyện** (`tone="blue"`); 0 tràn ngang, vùng chạm ≥ 44 px |
| Người học · Chế độ Shadow có chữ (`ShadowTextSession` — 1 đoạn & nhiều đoạn) | Đạt | Đạt | Đạt | Checkbox **Tôi đang đeo tai nghe** khóa nút **Bắt đầu đoạn (3s)** khi chưa tick và mở khi tick; tốc độ `0.75×` (mặc định + nhãn `Gợi ý lần đầu`) / `0.9×` / `1×` đổi `aria-pressed` đúng; chuyển đoạn & bật/tắt **Xem bản dịch** hoạt động tốt; chữ tiếng Anh có `lang="en"` |

### Kiểm tra kỹ thuật & A11y

- **Tràn ngang ở 375 px:** 0 px trên mọi màn hình.
- **Vùng chạm ≥ 44 × 44 px:** 0 phần tử tương tác dưới chuẩn trên mọi màn hình × mọi khổ.
- **Tên truy cập & ngôn ngữ:** 0 nút thiếu tên truy cập; `<html lang="vi">`, mọi câu tiếng Anh đặt `lang="en"`.
- **Focus bàn phím:** viền `3px solid` màu `tangerine` (`outline-offset: 3px`) hiển thị rõ khi nhấn `Tab`.
- **Console & Network:** 0 lỗi console ứng dụng, 0 request API lỗi trên các trang E05-US03 (chỉ có 1 cảnh báo `pg` DeprecationWarning cũ trên `/login` và `net::ERR_ABORTED` khi trình duyệt hủy tải metadata audio lúc chuyển trang).
- **Trạng thái khóa loa (`speakerLocked`):** đã xác minh luồng UI mở/khóa theo checkbox tai nghe trên trình duyệt; nhánh khóa khi micro báo `"Đang dùng loa"` được bao phủ bởi unit test `shadow-text-session.test.tsx`.

### Tổng kết chỗ lệch

- **Nghiêm trọng (Critical/High):** 0
- **Trung bình (Medium):** 0
- **Nhỏ (Low):** 0

## Sửa theo Review vòng 1 · 2026-12-20

### Các bước đã xong

- **Major #1:** Thêm `canRetryScore: boolean` vào `ShadowTextState` (`src/features/shadowing/components/shadow-text-session.tsx`), chỉ đặt `true` khi còn `pendingWav` hợp lệ và chỉ hiển thị nút **Chấm lại** khi `sessionState.canRetryScore` là `true`.
- **Major #2:** Tách `speakerLocked` và `micCheckedGood` khỏi dependency khởi tạo `createShadowTextController` (thêm `setSpeakerLocked(locked)` trên controller để không reset phiên khi đổi thiết bị micro, tự bật `headphoneConfirmed` khi `micCheckedGood` chuyển `true`); suy xuất `effectiveListeningNoScore = !speakerLocked && listeningNoScore` kèm `onPause` trên `<audio>` để dừng vòng `rAF` ngay khi khóa loa; tạo `AbortController` cho mỗi lượt `scoreWav`, truyền `signal` vào `adapter.assess()` và `abort()` trong `stopHardware()`/`cancel()`/`dispose()`.
- **Minor #3:** Đổi `key` của `ShadowPassagesEditor` trong `src/app/admin/lessons/[slug]/shadow-passages/page.tsx` thành `${slug}:${result.source}` để giữ nguyên thông báo lưu thành công sau `refresh()`.
- **Minor #4:** Tối ưu vòng `requestAnimationFrame` trong `ShadowTextSession` bằng `liveVisualRef` (`activeSegId`, `activeWordIndex`, `progressPct`), chỉ gọi `setState` khi từ đang đọc hoặc phần trăm tiến độ thay đổi.
- **Minor #5:** Bổ sung 4 unit test mới trong `src/features/shadowing/components/shadow-text-session.test.tsx` (hủy giữa `shadowing`, `dispose()` hủy `AbortSignal` lúc `scoring`, `canRetryScore` ở lỗi mic vs lỗi `assess()`, `setSpeakerLocked(true)` giữ nguyên `practicedScores`/`passageIndex`/`speed`) và thêm 3 fixture cho `shadowPassages` trong `packages/lesson-schema/fixtures/` (`valid/shadow-passages-hop-le.json`, `invalid/shadow-passages-rong.json`, `invalid/shadow-passages-sai-segment-id.json`).
- **Nit #6:** Cập nhật thông báo fallback 504 trong `src/lib/scoring/client.ts` dùng `${timeoutSeconds} giây` cho nhất quán.

### Lệnh xác minh

- `node scripts/agents/verify.mjs` → ĐẠT toàn bộ: `lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`, `build`.

### Chặn

(Không có)

### Ghi chú cho reviewer

- Đã xử lý đủ 6/6 phát hiện vòng 1 (2 major, 3 minor, 1 nit), không có lỗi hay cảnh báo lint mới.
