
## Lần implement · E05-US02 (2026-12-19)

### Các bước đã xong
- [x] **Bước 1 — Schema, pipeline & Admin đổi thứ tự câu shadowing**:
  - Thêm `tests.shadow` tùy chọn vào `packages/lesson-schema/lesson.schema.json` và sinh lại `packages/lesson-schema/src/lesson.generated.ts`.
  - Bỏ ép sort `edits['shadow']` trong `pipeline/src/noidi_pipeline/lesson/tests_workflow.py`; đóng gói `packed_tests['shadow']` trong `pipeline/src/noidi_pipeline/lesson/package.py`.
  - Bổ sung pytest trong `pipeline/tests/test_lesson_tests_workflow.py` và `pipeline/tests/test_lesson_package.py`.
  - Cập nhật `ShadowSection` trong `src/features/admin/components/tests-editor.tsx` với danh sách thứ tự có nút Lên/Xuống và thêm chuỗi tiếng Việt vào `src/content/admin.ts`.
- [x] **Bước 2 — Logic thuần shadowing**:
  - Tạo `src/features/shadowing/queue.ts` + `queue.test.ts` (`extractShadowSegmentIds`, `buildRepeatQueue`).
  - Tạo `src/features/shadowing/chunks.ts` + `chunks.test.ts` (`splitIntoChunks`, `buildPracticePlan`).
  - Tạo `src/features/shadowing/vad.ts` + `vad.test.ts` (`computeMaxRecordMs`, `createVadTracker`, `trimSilence`).
- [x] **Bước 3 — Server lưu `speech_attempt` & `ClientScoringAdapter`**:
  - Mở rộng `POST /api/speech-assess` (`src/app/api/speech-assess/route.ts`) hỗ trợ `persist=1`, kiểm tra bài `published` + `segmentId` qua `withUser`, lưu `speech_attempt` từ kết quả do server tính; `persist=0` không lưu.
  - Cập nhật `src/lib/scoring/types.ts` và `src/lib/scoring/client.ts` (`AssessOptions.persist`, `AssessmentResult.attemptId`).
  - Bổ sung unit test trong `src/app/api/speech-assess/route.test.ts` và `src/lib/scoring/client.test.ts`.
- [x] **Bước 4 — Truyền `shadowSegmentIds` và thông tin bài xuống `ShadowingStep`**:
  - Cập nhật `getLearnLesson` (`src/features/player/data.ts`), `getPreviewLesson` (`src/features/admin/data.ts`), `src/app/(app)/lesson/[slug]/learn/page.tsx`, `src/app/admin/lessons/[slug]/preview/page.tsx`, và `src/features/listening/components/lesson-flow.tsx`.
- [x] **Bước 5 — Bộ ghi âm VAD, tín hiệu âm thanh & `useClipPlayer` `onEnded`**:
  - Mở rộng `useClipPlayer` (`src/features/vocab/use-clip-player.ts`) thêm callback `onEnded` chỉ gọi khi clip phát hết tự nhiên.
  - Tạo `src/features/shadowing/cue.ts` (`playTurnCue`) và `src/features/shadowing/vad-recorder.ts` (`createVadRecorder`).
- [x] **Bước 6 — Giao diện `RepeatSession`, tô màu từ & tích hợp vào `ShadowingStep`**:
  - Bổ sung chuỗi tiếng Việt nhánh `repeat` trong `src/content/shadowing.ts`.
  - Tạo `src/features/shadowing/components/repeat-word-list.tsx` và `src/features/shadowing/components/repeat-session.tsx`.
  - Mở chế độ **Nghe – nhắc lại** và gắn `RepeatSession` trong `src/features/shadowing/components/shadowing-step.tsx`.

### Lệnh xác minh
- `npm run schema:generate && node scripts/agents/verify.mjs schema pipeline` → ĐẠT (`schema`, `pipeline`).
- `node node_modules/vitest/vitest.mjs run src/features/shadowing/queue.test.ts src/features/shadowing/chunks.test.ts src/features/shadowing/vad.test.ts` → ĐẠT (3 files, 16/16 tests).
- `node node_modules/vitest/vitest.mjs run src/app/api/speech-assess/route.test.ts src/lib/scoring/client.test.ts` → ĐẠT (2 files, 14/14 tests).
- `node scripts/agents/verify.mjs` → ĐẠT (`lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`); lần chạy `build` đầu gặp Next.js security nudge (exit 1 một lần theo cơ chế nhắc nâng cấp của Next.js), chạy lại `node scripts/agents/verify.mjs build` → ĐẠT (`build`).

### Ruling
- `Ruling`: Thêm chuỗi `shadowOrderTitle`, `shadowMoveUp`, `shadowMoveDown` vào `adminCopy.testsTab` (thay vì `adminCopy.tests` như ghi ngắn trong UI spec mục A) — vì `src/content/admin.ts` và `src/features/admin/components/tests-editor.tsx` đang dùng nhánh `adminCopy.testsTab` — cái giá nếu sai: gần như không có, chỉ là tên khóa nội bộ.
- `Ruling`: Khi `POST /api/speech-assess` lưu thành công `speech_attempt`, trả `attemptId` ở cả top-level `{ result: { ...result, attemptId }, quota, attemptId }` — để khớp cả bảng hợp đồng mục 5 lẫn mô tả Bước 3 mà không làm vỡ caller nào — cái giá nếu sai: thừa 1 trường chuỗi UUID rất nhỏ trong JSON trả về.
- `Ruling`: Thêm phương thức `setAutoStop(enabled: boolean)` trên `VadRecorder` — để khi người học tắt công tắc **Rảnh tay** ngay giữa lúc đang ghi âm thì bộ VAD ngừng tự dừng mà không phải hủy bản ghi đang nói — cái giá nếu sai: không có, hoàn toàn tương thích ngược.

### Chặn
(không có)

### Ghi chú cho reviewer
- Kiểm tra đặc biệt:
  1. `POST /api/speech-assess` khi `persist="1"` xác thực `status = 'published'` và `segmentId` thuộc `pinnedVersion` trước khi gọi adapter & trừ quota, đồng thời chỉ lấy điểm từ `AssessmentResult` do server tính (bỏ qua mọi trường điểm từ `FormData`).
  2. Preview admin (`/admin/lessons/[slug]/preview`) gọi `RepeatSession` với `mode="preview"` nên không gắn `persist`, vẫn chấm thật & tính quota nhưng không ghi vào `public.speech_attempt`.
  3. Trong `RepeatSession`, kiểm tra chuyển trạng thái rảnh tay ↔ thủ công, nút **Chấm lại** giữ WAV sau lỗi mạng/timeout, và dọn tài nguyên (audio, mic, timer, `AbortController`) khi rời trang/ẩn tab.


## Kiểm tra UI

- **Môi trường:** `http://localhost:8050/lesson/standup-delay-b1/learn` (đăng nhập qua OTP Mailpit với `ui-check@noidi.local`).
- **Lưu ý công cụ:** MCP `noidi_playwright` báo thiếu `/opt/google/chrome/chrome`, nên đã dùng trực tiếp Playwright Chromium cục bộ (`node_modules/playwright`) để chạy đầy đủ các bước kiểm tra và chụp ảnh.
- **Luồng tương tác đã xác minh:**
  - Chuyển sang bước **Shadowing** trên thanh bước → thẻ chế độ **Nghe – nhắc lại** hiện nút **Bắt đầu luyện** (không còn nhãn "Sắp có").
  - Bấm **Bắt đầu luyện** → mở `RepeatSession`:
    - Thanh trên có nút **Quay lại chế độ**, công tắc **Rảnh tay** mặc định bật (`aria-pressed="true"`), hiển thị tiến độ `Mục 1/6` và `Lần 0/5`.
    - Thẻ câu hiển thị huy hiệu nguồn (`Trọng tâm`), tên người nói (`Linh`), câu tiếng Anh có `lang="en"` (`“Yesterday I finished the login flow.”`), nút **Xem bản dịch** ↔ **Ẩn bản dịch** hoạt động đúng, nút **Nghe lại** và **Nghe 0.75×**.
    - Tắt công tắc **Rảnh tay** sang **Thủ công** (`aria-pressed="false"`) → hiển thị nút ghi thủ công **Bấm để nói**, không phát sinh lỗi JS/React.
    - Toàn bộ nút tương tác đạt vùng chạm tối thiểu `>= 44 px` (44 px – 52 px).

| Màn hình | 375×812 px | 768×1024 px | 1280×800 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `RepeatSession` (`/lesson/standup-delay-b1/learn`, bước Shadowing → Nghe – nhắc lại) | **Đạt** (`scrollWidth 375/375`, không tràn ngang; nút xếp gọn theo cột) — [`repeat-375.png`](screens/repeat-375.png) | **Đạt** (`scrollWidth 768/768`, không tràn ngang; thanh trên & nhóm nút nằm ngang cân đối) — [`repeat-768.png`](screens/repeat-768.png) | **Đạt** (`scrollWidth 1280/1280`, không tràn ngang; bố cục gọn trong `max-w-3xl`) — [`repeat-1280.png`](screens/repeat-1280.png) | Nhãn tiến độ hiển thị `Mục 1/6` (thay vì `Câu 1/6` như wireframe mẫu) để bao quát cả cụm ý — hợp lý, không lệch chức năng. |

- **Console & lỗi trang:**
  - `pageerror`: **0 lỗi**.
  - Lỗi JS/React phía trình duyệt: **0 lỗi**.
  - Ghi nhận 1 cảnh báo từ dev server Next.js chuyển tiếp ra console (`DeprecationWarning: Calling client.query() when the client is already executing a query is deprecated and will be removed in pg@9.0`), không liên quan tới UI của `RepeatSession`.

## Lần sửa review vòng 1 · E05-US02 (2026-12-19)

### Các bước đã xong (8/8 phát hiện)
- [x] **#1 (`src/features/shadowing/components/repeat-session.tsx`)**: Trong `handleReplay`, gọi `abortController?.abort()`, `getRecorder().cancel()`, đặt `level: 0`; khi `phase` đang là `"playing" | "cue" | "recording" | "scoring"`, chuyển sang `"playing"` kèm `onEnded` đưa về `"idle"` và `onError` đưa về `"error"`.
- [x] **#2 (`src/features/shadowing/vad.ts`, `src/features/shadowing/vad-recorder.ts`, `src/features/shadowing/vad.test.ts`)**: Expose `getThreshold()` trên `createVadTracker`; trong `finalize()`, nếu `stopReason === "no_speech"` trả ngay `hadSpeech: false` không gọi `trimSilence`, ngược lại truyền `{ threshold: tracker.getThreshold() }` vào `trimSilence`. Đã thêm unit test kiểm tra ngưỡng hiệu chỉnh trong phòng ồn.
- [x] **#3 (`src/features/shadowing/vad-recorder.ts`)**: Thêm `startGen` tăng trong `start()` và `cleanup()`/`cancel()`; sau mỗi `await` (`getUserMedia`, `audioCtx.resume`, `audioWorklet.addModule`), nếu `gen !== startGen` thì dừng sạch `MediaStream`, đóng `AudioContext`, thu hồi `workletUrl` và thoát mà không bật `recording = true`.
- [x] **#4 (`src/lib/scoring/client.ts`, `src/lib/scoring/client.test.ts`)**: Với HTTP `429` có `body?.code === "rate_limited"`, ném `ScoringError("provider_error", ..., { status: 429 })` thay vì `quota_exceeded` để giữ WAV và không khóa chấm cả phiên. Đã thêm unit test.
- [x] **#5 (`src/features/vocab/use-clip-player.ts`, `src/features/shadowing/components/repeat-session.tsx`, `src/content/shadowing.ts`)**: Thêm `onError?: () => void` vào `useClipPlayer.play(...)`; `RepeatSession` truyền `onError` chuyển `phase` sang `"error"` kèm thông báo lỗi phát audio và nút Thử lại / Bấm để nói (không kẹt `"playing"`).
- [x] **#6 (`src/features/shadowing/components/repeat-session.test.tsx`)**: Tách `createRepeatController` trong `repeat-session.tsx` và viết 8 ca kiểm thử đầy đủ (render `aria-pressed="true"` + tắt sang Thủ công, bấm 0.75× giữa `playing`/`recording`/`scoring`, `visibilitychange` + `dispose`, `no_speech`, lỗi mạng giữ WAV để **Chấm lại**, `quota_exceeded` vẫn nghe/ghi được, chặn ở 5 lần thử, lỗi phát audio `onError`).
- [x] **#7 (`src/app/api/speech-assess/route.ts`, `src/app/api/speech-assess/route.test.ts`)**: Tách `insert into public.speech_attempt` ra ngoài khối `try/catch` của `adapter.assess(...)`, trả `500` gọn nếu DB lỗi mà không ghi đè/nhân đôi `speech_usage_log`. Đã thêm unit test xác nhận `recordSpeechUsage` chỉ gọi đúng 1 lần.
- [x] **#8 (`packages/lesson-schema/fixtures/`)**: Thêm `tests.shadow` vào `valid/mcq-co-giai-thich.json` và tạo 2 fixture lỗi `invalid/shadow-trung-id.json` (`uniqueItems`) và `invalid/shadow-sai-segment-id.json` (`SegmentId`).

### Lệnh xác minh
- `node scripts/agents/verify.mjs` → ĐẠT toàn bộ (`lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`, `build`).

### Ruling
- `Ruling`: Tách bộ điều khiển trạng thái `createRepeatController` (export trực tiếp từ `src/features/shadowing/components/repeat-session.tsx`) và dùng `renderToStaticMarkup` để test trong `repeat-session.test.tsx` — vì repo cấu hình Vitest `environment: "node"` và không cài `jsdom`/`@testing-library/react` (và không được thêm gói mới) — cái giá nếu sai: kiểm thử DOM event trình duyệt đầy đủ vẫn dựa vào Playwright UI verifier ở bước sau.

### Chặn
(không có)

### Ghi chú cho reviewer
- Đã sửa đủ 8/8 phát hiện (#1–#8) và toàn bộ `node scripts/agents/verify.mjs` (gồm cả `build`) đều xanh trong 1 lượt.
