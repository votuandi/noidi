## Báo cáo implement · E04-US01 (2026-12-11)

### Các bước đã xong

- [x] **Bước 1** — Schema bài học và Pipeline Python (`explanation` tùy chọn): cập nhật `packages/lesson-schema/lesson.schema.json`, sinh lại `packages/lesson-schema/src/lesson.generated.ts`, tạo fixture `packages/lesson-schema/fixtures/valid/mcq-co-giai-thich.json`, cập nhật `tests.schema.json`, `prompts/tests.md`, `tests_workflow.py`, `package.py`, thêm test trong `pipeline/tests/test_lesson_tests_workflow.py`.
- [x] **Bước 2** — Logic thuần trắc nghiệm & unit test: tạo `src/features/tests/mcq.ts` (`fullMcqFrom`, `publicMcqFrom`, `shuffleIndices`, `createShuffleMap`, `gradeMcq`, `parseMcqAttemptBody`) và `src/features/tests/mcq.test.ts`.
- [x] **Bước 3** — API chấm điểm và lưu `POST /api/test-attempt`: tạo `src/app/api/test-attempt/route.ts` và `src/app/api/test-attempt/route.test.ts` (kiểm Origin, session, giới hạn 4096 B, chấm điểm ở server theo phiên bản ghim, ghi `public.test_attempt`).
- [x] **Bước 4** — Copy tiếng Việt & UI Trắc nghiệm: tạo `src/content/tests.ts`, `src/features/tests/components/practice-audio-bar.tsx`, `src/features/tests/components/mcq-test.tsx`, `src/features/tests/components/test-step.tsx`.
- [x] **Bước 5** — Mở bước Bài test cho Người học & Xem trước Admin: cập nhật `passes.ts`, `passes.test.ts`, `src/features/player/data.ts`, `src/app/(app)/lesson/[slug]/learn/page.tsx`, `src/features/admin/data.ts` (`getPreviewLesson`), `src/app/admin/lessons/[slug]/preview/page.tsx`, `src/features/listening/components/lesson-flow.tsx`.
- [x] **Bước 6** — Admin tab Bài test: cập nhật `src/content/admin.ts`, `src/features/admin/tests-state.ts`, `src/features/admin/data.ts` (`getTestsTab`), `src/app/admin/lessons/[slug]/tests/page.tsx`, `src/features/admin/components/tests-editor.tsx` (ô sửa `explanation` và nút Làm thử trắc nghiệm đọc trực tiếp `edits.mcq`).

### Lệnh xác minh

- `node scripts/agents/verify.mjs`:
  - `ĐẠT  lint`
  - `ĐẠT  types`
  - `ĐẠT  test`
  - `ĐẠT  schema`
  - `ĐẠT  seed`
  - `ĐẠT  skills`
  - `ĐẠT  pipeline`
- `node scripts/agents/verify.mjs build` (lần chạy đầu dừng do thông báo security nudge của Next.js 16.4, chạy lại ngay sau đó):
  - `ĐẠT  build`

### Chặn

(Không có.)

### Ghi chú cho reviewer

- `Ruling:` Sửa file test `pipeline/tests/test_lesson_tests_workflow.py` thay vì `pipeline/tests/test_tests_workflow.py` như ghi trong `cooking.md` — file `test_tests_workflow.py` không tồn tại trong repo, file thật của workflow tests là `test_lesson_tests_workflow.py` — không có cái giá đáng kể; giữ cấu trúc test thống nhất với repo.
- `Ruling:` Trong `McqTest` (`src/features/tests/components/mcq-test.tsx`), dùng `<div>` + `<Button type="button">` thay vì `<form>` + `<Button type="submit">` — `TestsEditor` đã bọc `McqSection` trong `<form>`, lồng `<form>` trong `<form>` vi phạm HTML và dễ kích hoạt submit nhầm form lưu của Admin — cái giá nếu sai là không hỗ trợ nhấn Enter để nộp bài trắc nghiệm, nhưng với MCQ dùng radio button thì bấm nút tường minh an toàn hơn.
- `Ruling:` Mở rộng `McqSegmentRef.vi` thành `string | null | undefined` trong `src/features/tests/mcq.ts` — khớp trực tiếp với `PlayerSegment.vi: string | null` từ `segmentsFromPayload` mà không cần ánh xạ thừa — tương thích ngược hoàn toàn.
- Trong `src/app/api/test-attempt/route.ts`, import các module nội bộ không bị mock bằng đường dẫn tương đối (`../../../...`) giống `src/app/api/listen-pass/route.ts` để Vitest resolve được khi không có alias `@/`.

## Kiểm tra UI

- **Công cụ & môi trường:** `noidi_playwright` MCP báo lỗi khởi tạo (`Chromium distribution 'chrome' is not found at /opt/google/chrome/chrome`), nên đã chạy trực tiếp Playwright Chromium 156 (`node_modules/playwright`) trên dev server local (`http://localhost:8050`, Postgres `55432`, Mailpit `55080`) với phiên người dùng thật đăng nhập qua `/login` (cấp quyền admin + `listen_passes = 1` cho `standup-delay-b1`). Dev server đã được tắt sau khi kiểm tra xong.
- **Ảnh chụp:** `docs/work/E04-US01/screens/` (`learn-test-default-{375,768,1280}.png`, `learn-test-practice-{375,1280}.png`, `learn-test-result-{375,768,1280}.png`, `admin-preview-test-{375,768,1280}.png`).

### Bảng màn hình × khổ

| Màn hình / Trạng thái | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/lesson/standup-delay-b1/learn` — Bài test (mặc định) | Đạt | Đạt | Đạt | Ẩn thanh audio mặc định; thanh 4 phần cuộn ngang ở 375 px; `Nộp bài` disabled (`Đã chọn 0/3 câu`); không tràn ngang; vùng chạm ≥ 44 px |
| `/lesson/standup-delay-b1/learn` — Bật Chế độ luyện | Đạt | — | Đạt | Hiện `PracticeAudioBar` không có phụ đề; nút Phát/Tạm dừng & tốc độ (`1×` → `1.25×`) ≥ 44 px; thời gian `tabular-nums` |
| `/lesson/standup-delay-b1/learn` — Sau khi nộp bài (sai 1/3) | **Lệch (Trung bình)** | Đạt | Đạt | `POST /api/test-attempt` trả `200`, ghi 1 dòng mới vào `public.test_attempt` (`type='mcq'`, `score=66.67`, `practiceMode=true`); focus chuyển vào `Kết quả trắc nghiệm`; giải thích + đoạn bằng chứng (`lang="en"` + dịch) + nút `Nghe lại đoạn này` → `Dừng` (chuyển câu tự dừng câu cũ) hoạt động đúng; `Làm lại` reset & xáo trộn lại thứ tự phương án. **Lệch ở 375 px:** khi câu đúng có cả 2 nhãn `Đáp án đúng` + `Bạn chọn`, chữ phương án bị bó hẹp (~70 px) xuống 1 từ/dòng (`mcq-test.tsx:292`) |
| `/admin/lessons/standup-delay-b1/preview` — Bài test | **Lệch (Trung bình)** | Đạt | Đạt | Hiện nhãn `Chế độ làm thử — không lưu kết quả.`; nộp bài gọi **0** request `/api/test-attempt` và **0** request `/api/events`, số dòng `test_attempt` không đổi. Lặp cùng lỗi bó chữ phương án ở 375 px khi có cả 2 nhãn |
| `/admin/lessons/clarify-requirement-b1/tests` — Tab Bài test (local) | Chưa kiểm trực tiếp UI `Làm thử trắc nghiệm` | — | — | Không có bài local nào trong `content/lessons/` đang có `tests.json` (trang hiện `Chưa có bài test.`). Đã đối chiếu code `tests-editor.tsx` khớp spec (`Làm thử trắc nghiệm`, ô `Giải thích tiếng Việt (tùy chọn)` `maxLength={400}`) |

### Chi tiết chỗ lệch & lỗi

- **Nghiêm trọng (0):** Không có.
- **Trung bình (1 — đã sửa sau kiểm tra UI):**
  1. `src/features/tests/components/mcq-test.tsx:290-308` — Đã đổi sang `flex-col sm:flex-row sm:items-center sm:justify-between` và đặt nhãn `Đáp án đúng` / `Bạn chọn` xuống hàng riêng (căn lề `pl-8 sm:pl-0`) trên màn 375 px để chữ phương án không bị bó hẹp.
- **Nhẹ / ngoài phạm vi E04-US01 (1):**
  1. `src/features/listening/components/step-bar.tsx:16` (có sẵn trước E04-US01) — Nút bước đang mở (`bg-ink text-white`) có `hover:bg-white/70`, khi con trỏ nằm trên nút `Bài test` sau khi bấm thì chữ trắng trên nền trắng mờ (tương phản kém).
- **Console / Network / A11y:** 0 lỗi JS phía client, 0 lỗi `pageerror`, 0 request `>= 400`, 0 tràn ngang, 0 nút thiếu tên truy cập, 0 vùng chạm < 44 px. (Chỉ có 1 cảnh báo `pg` DeprecationWarning phía server ở trang `/login` không liên quan E04-US01.)
