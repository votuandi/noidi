## Báo cáo triển khai · E04-US02

### Các bước đã xong

- [x] Bước 1 — Tạo logic thuần `src/features/tests/gaps.ts` và unit test `src/features/tests/gaps.test.ts` (trích xuất công khai/đầy đủ, chuẩn hóa, Damerau–Levenshtein, `isNearMatch` kèm ngoại lệ `final-s`/`final-ed`, ánh xạ 6 `kind` → 4 nhóm lỗi, chấm điểm + `byGroup`, `buildSegmentRuns` tách dấu câu/kẹp biên/bỏ chồng lấp, `parseGapAttemptBody`).
- [x] Bước 2 — Mở rộng `POST /api/test-attempt` (`src/app/api/test-attempt/route.ts` + `route.test.ts`) hỗ trợ `type: "gap"`, nâng `readLimited` lên `8192` byte, chấm 100% ở server theo `pinnedVersion`, lưu `public.test_attempt` (`type = 'gap'`, `byGroup`).
- [x] Bước 3 — Cập nhật chuỗi giao diện tiếng Việt trong `src/content/tests.ts` và `src/content/admin.ts`.
- [x] Bước 4 — Tạo component dùng chung `src/features/tests/components/gap-test.tsx` (ô điền trong dòng, phát từng câu tối đa 3 lượt trước khi nộp và mở khóa sau nộp, chống bàn phím che trên 375 px qua `scrollIntoView` + `visualViewport` + `pb-[45vh] sm:pb-0`, hiển thị kết quả + đáp án + nhóm lỗi).
- [x] Bước 5 — Mở tab Điền từ trong `TestStep` và nối dữ liệu vào `getLearnLesson`, `learn/page.tsx`, `getPreviewLesson`, `preview/page.tsx`, `LessonFlow` (bắn `track("test_submitted", { ..., type: "gap", score })` chỉ ở `mode="learner"`).
- [x] Bước 6 — Nâng cấp `GapsSection` trong `src/features/admin/components/tests-editor.tsx` cho phép chỉnh `segmentId`, `wordStart`, `wordCount` (kẹp biên theo câu mới) và thêm nút Làm thử điền từ dùng `GapTest mode="preview"`.

### Lệnh xác minh

- `node scripts/agents/verify.mjs` → **ĐẠT toàn bộ** (`lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`, `build`).
  - Lưu ý: lần chạy `build` đầu tiên bị Next.js dừng bởi cảnh báo bảo mật tự động (yêu cầu chạy lại lệnh); lần chạy lại thành công hoàn toàn (exit code 0).

### Ruling

- Ruling: `isNearMatch` tự gọi `normalizeGapText` ở đầu hàm — giúp hàm an toàn dù caller truyền chuỗi thô hay đã chuẩn hóa (idempotent) — cái giá nếu sai gần như bằng 0 (chi phí chuẩn hóa một cụm ngắn không đáng kể).
- Ruling: Định nghĩa `GapSegment.words` là `readonly string[]` — khớp trực tiếp với `TestsSegment` trong `TestsEditor` không cần map lại, còn `LessonFlow` map `lesson.segments` (`w.t`) bằng `useMemo` — cái giá nếu sai là cần đổi kiểu nếu sau này cần timestamp từng từ trong `GapTest`.

### Chặn

(Không có.)

### Ghi chú cho reviewer

- Kiểm tra không rò rỉ `answers`/`kind` ở nhánh learner: `getLearnLesson` chỉ gọi `publicGapsFrom`, `preview/page.tsx` chỉ truyền `id/segmentId/wordStart/wordCount` vào prop `gaps` của `LessonFlow`.
- Kiểm tra `mode="preview"` (cả Preview lẫn Admin Làm thử) không gọi `/api/test-attempt` và không bắn `track("test_submitted")`.
- Kiểm tra trải nghiệm 375 px khi focus ô input và khi nộp bài với `GapTest`.


## Kiểm tra UI

> Công cụ: Playwright Chromium 156.0.8078.4 (`noidi_playwright` MCP báo thiếu `/opt/google/chrome/chrome` trên máy host nên chạy trực tiếp bằng Playwright Chromium cài trong workspace và soi ảnh từng màn hình). Console errors: `0`. Failed network requests: `0`.

### Bảng kiểm tra theo màn hình × khổ

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú / Ảnh |
| --- | --- | --- | --- | --- |
| Người học · Điền từ (chưa nộp) `/lesson/standup-delay-b1/learn` | Đạt | Đạt | Đạt | Không tràn ngang, nút & ô nhập ≥ 44 px, `lang="en"` + `aria-label` + tắt autocomplete/spellcheck đầy đủ (`learner-gaps-{375,768,1280}.png`) |
| Người học · 375 px mô phỏng bàn phím (`375×420`) | Đạt | — | — | Focus ô cuối `s4` + thu hẹp viewport → câu đang điền & ô nhập nằm gọn giữa vùng nhìn thấy, viền focus `tangerine` rõ (`learner-gaps-keyboard-375.png`) |
| Người học · Nghe câu `0/3 → 3/3` & khóa trước nộp | **Lệch (nên sửa)** | **Lệch (nên sửa)** | **Lệch (nên sửa)** | Bộ đếm `0/3 → 1/3 → 2/3 → 3/3` đúng, nhưng ở lượt thứ 3 nút chuyển sang `Dừng` đồng thời bị `disabled` ngay nên không bấm dừng được khi audio đang phát |
| Người học · Kết quả sau nộp (`POST /api/test-attempt` 200) | Đạt | Đạt | Đạt | Điểm `3/6 · 50%`, focus chuyển về tiêu đề kết quả, đủ 4 nhóm lỗi, hiện đúng/gần đúng/sai kèm icon + nhãn chữ + đáp án, `readOnly`, mở khóa nút `Nghe lại` (`learner-gaps-result-{375,768,1280}.png`) |
| Admin Preview `/admin/lessons/standup-delay-b1/preview` | — | — | Đạt | Hiện banner chế độ làm thử, bấm Kiểm tra không gửi `POST /api/test-attempt` (`admin-preview-gaps-1280.png`) |
| Admin `TestsEditor` · `GapsSection` + Làm thử điền từ `/admin/lessons/<slug>/tests` | Đạt | Đạt | **Lệch (nhỏ)** | Thêm đáp án thay thế → Làm thử tính Đúng; sai 1 ký tự từ > 5 chữ (`checked` → `chexked`) → Gần đúng · Lỗi chính tả; không gửi `POST /api/test-attempt` (`admin-tests-gaps-{375,768,1280}.png`, `admin-tests-try-result-1280.png`) |

### Chỗ lệch cần xử lý

1. **[Nên sửa] Nút `Dừng` bị `disabled` khi đang phát lượt thứ 3 trước khi nộp** (`src/features/tests/components/gap-test.tsx:277,305`):
   - Khi bấm nghe lượt 3 (`2/3 → 3/3`), `playCounts[seg.id]` tăng lên `3` ngay nên `limitReached` thành `true` trong khi `isPlaying` vẫn là `true`. Nút đặt `disabled={limitReached}` khiến nút `Dừng` bị khóa và không thể dừng audio đang phát.
   - Đề xuất: đổi thành `disabled={limitReached && !isPlaying}`.
2. **[Nhỏ] Thứ tự dòng kết quả dưới câu không khớp thứ tự chỗ trống khi `gaps` không sắp theo `wordStart`** (`src/features/tests/components/gap-test.tsx:278-280`):
   - `buildSegmentRuns` và `gapOrderMap` sắp theo `wordStart`, nhưng `segResults` map theo thứ tự mảng `segGaps` gốc, nên câu có nhiều chỗ trống (như `s1` trong `admin-tests-try-result-1280.png`) hiển thị danh sách kết quả bị đảo thứ tự so với ô điền.
   - Đề xuất: sắp xếp `segGaps` theo `wordStart` (giống `gapOrderMap`) trước khi map `segResults`.
3. **[Nhỏ] Ô select `Từ bắt đầu` (`7rem`) trong `GapsSection` hơi hẹp trên 768/1280 px** (`src/features/admin/components/tests-editor.tsx:101`):
   - Khớp đúng UI spec `sm:grid-cols-[1fr_7rem_7rem]`, nhưng chữ như `#6: checked` bị cắt còn `#6: che`. Có thể mở rộng cột này lên `9rem`–`10rem` nếu muốn đọc trọn từ mà không cần mở dropdown.

### Sau kiểm tra UI (điều phối viên sửa)

- Đã sửa `gap-test.tsx`: nút `Dừng` giữ khả năng bấm khi đang phát lượt nghe thứ 3 (`disabled={limitReached && !isPlaying}`), và `segResults` sắp xếp theo `wordStart`.
- Đã sửa `tests-editor.tsx`: nới cột select `Từ bắt đầu` lên `10rem` (`sm:grid-cols-[1fr_10rem_7rem]`) tránh cắt chữ trên 768/1280 px.
- Chạy lại `node scripts/agents/verify.mjs` → ĐẠT 8/8 (`lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`, `build`).
