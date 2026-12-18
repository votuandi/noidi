## Báo cáo thực hiện · E04-US03 · 2026-12-18

### Các bước đã xong

- [x] **Bước 1 — Logic thuần và unit test Chép chính tả**: Tạo `src/features/tests/dictation.ts` và `src/features/tests/dictation.test.ts` (chuẩn hóa, viết tắt 2 chiều không mở rộng `'s` sở hữu cách, căn chuỗi Levenshtein, phân loại 5 loại lỗi, tính điểm câu/bài, tính khoảng audio `[startMs, endMs]` cho từ lỗi & từ thừa, parser body gửi API).
- [x] **Bước 2 — Mở rộng `useClipPlayer` và `POST /api/test-attempt`**: Thêm tùy chọn `playbackRate` (`preservesPitch = true`, không dùng `any`) vào `src/features/vocab/use-clip-player.ts`; thêm nhánh `type: "dictation"` vào `src/app/api/test-attempt/route.ts` và bổ sung test trong `src/app/api/test-attempt/route.test.ts`.
- [x] **Bước 3 — Chuỗi giao diện và component `DictationTest`**: Bổ sung chuỗi tiếng Việt vào `src/content/tests.ts` & `src/content/admin.ts`; tạo `src/features/tests/components/dictation-test.tsx` theo UI spec và a11y (nút chạm `min-h-11`, tốc độ `1×`/`0.75×`, giới hạn 3 lượt trước khi kiểm tra, diff có nút nghe từng lỗi đồng bộ với danh sách giải thích).
- [x] **Bước 4 — Nối vào `TestStep`, `LessonFlow`, trang học và xem trước admin**: Bật tab **Chép chính tả** trong `src/features/tests/components/test-step.tsx`, nối `dictation`/`dictationSegments`/`submitDictation` trong `src/features/listening/components/lesson-flow.tsx`, cập nhật `src/features/player/data.ts`, `src/app/(app)/lesson/[slug]/learn/page.tsx`, `src/features/admin/data.ts`, và `src/app/admin/lessons/[slug]/preview/page.tsx`.
- [x] **Bước 5 — Cập nhật Admin tab Bài test**: Truyền thêm `wordTimings` trong `src/app/admin/lessons/[slug]/tests/page.tsx`; thêm nút **Làm thử chép chính tả** và **Thêm câu** (tối đa 5) vào `DictationSection` của `src/features/admin/components/tests-editor.tsx`.

### Lệnh xác minh

- Bước 1: `node scripts/agents/verify.mjs test` → `ĐẠT test`
- Bước 2: `node scripts/agents/verify.mjs test types` → `ĐẠT test`, `ĐẠT types`
- Bước 3: `node scripts/agents/verify.mjs types lint` → `ĐẠT types`, `ĐẠT lint`
- Bước 4: `node scripts/agents/verify.mjs types lint test` → `ĐẠT types`, `ĐẠT lint`, `ĐẠT test`
- Bước 5 & cuối:
  - `node scripts/agents/verify.mjs` → `ĐẠT lint`, `ĐẠT types`, `ĐẠT test`, `ĐẠT schema`, `ĐẠT seed`, `ĐẠT skills`, `ĐẠT pipeline` (`build` dừng lần đầu do cảnh báo bảo mật một lần của Next.js)
  - `node scripts/agents/verify.mjs build` → `ĐẠT build`

### Chặn

(Không có)

### Ghi chú cho reviewer

- Ruling: Khi truy vết DP trong `alignUnits` (`src/features/tests/dictation.ts`), ưu tiên nhánh `match` (`subCost === 0`) và `missing-final-sound` (`subCost = 0.9`), sau đó `del`/`ins` trước `sub` thường khi đồng chi phí — đảm bảo trường hợp thiếu 1 từ rồi thừa 1 từ cạnh một từ khớp (vd `"to check"` vs `"check really"`) giữ lại từ khớp `"check"` thay vì biến thành 2 lỗi `wrong-word` — cái giá nếu sai: trường hợp thay thế 2 từ hoàn toàn khác nhau vẫn chọn 2 `sub` vì rẻ hơn `del+ins`, chỉ đổi ưu tiên khi hòa điểm với một `match`.
- Lưu ý về `build`: Lần chạy đầu của `next build` xuất cảnh báo bảo mật khuyến nghị nâng cấp Next.js (one-time nudge) và chạy lại ngay sau đó thì `ĐẠT build`. Không nâng cấp gói theo quy tắc phạm vi story.

## Kiểm tra UI

> Công cụ: Playwright Chromium trong workspace (`noidi_playwright` MCP báo thiếu `/opt/google/chrome/chrome` trên máy host nên chạy trực tiếp bằng Playwright Chromium và soi ảnh từng màn hình ở 375 / 768 / 1280 px). Console errors: `0`. Failed network requests: `0`.

### Bảng kiểm tra theo màn hình × khổ

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú / Ảnh |
| --- | --- | --- | --- | --- |
| Admin tab Bài test · `DictationSection` `/admin/lessons/<slug>/tests` | Đạt | Đạt | Đạt | Không tràn ngang, nút **Thêm câu** hiện khi < 5 câu (3 → 5 câu ẩn nút → xóa về 3 câu hiện lại), vùng chạm ≥ 44 px (`admin-tests-dictation-{375,768,1280}.png`) |
| Admin tab Bài test · **Làm thử chép chính tả** (bỏ `-s`, bỏ `to`, thêm thừa) | **Lệch (nhỏ)** | **Lệch (nhỏ)** | **Lệch (nhỏ)** | Hiện banner chế độ làm thử, KHÔNG gửi `POST /api/test-attempt`; tô đúng màu & phân loại `"Thiếu âm cuối"` (`check → checks`), `"Thiếu từ chức năng"` (`to`), `"Thừa từ"` (`really`); bấm lỗi phát đúng đoạn audio (~7.44 s cho `checks`) và đồng bộ `Dừng` / `aria-pressed="true"`; focus chuyển vào tiêu đề kết quả; nút token từ ngắn (`to`) rộng 40 px < 44 px (`admin-tests-try-result-{375,768,1280}.png`) |
| Người học · Chép chính tả (chưa nộp) `/lesson/standup-delay-b1/learn` | Đạt | Đạt | Đạt | Không tràn ngang, nút tốc độ `1× ↔ 0.75×` đổi đúng `aria-pressed`, đếm `0/3 → 3/3` (lượt 3 đang phát vẫn bấm `Dừng` được, dừng xong mới khóa `Hết 3/3 lượt`), `textarea` đủ `lang="en"`, `aria-label`, tắt autocomplete/spellcheck (`learner-dictation-{375,768,1280}.png`) |
| Người học · Kết quả sau nộp (`POST /api/test-attempt` 200) & **Làm lại** | **Lệch (nhỏ)** | **Lệch (nhỏ)** | **Lệch (nhỏ)** | Nộp bài `200 OK`, focus về tiêu đề kết quả (`85% · 3 câu · 3 lỗi`), mở khóa `Nghe lại`, `textarea` thành `readOnly`, **Làm lại** reset sạch về `0/3`; nút token từ ngắn (`by`) rộng 41 px < 44 px (`learner-dictation-result-{375,768,1280}.png`) |
| Admin Preview `/admin/lessons/standup-delay-b1/preview?source=db` | — | — | Đạt | Hiện banner chế độ làm thử, bấm **Kiểm tra** chấm tại chỗ và KHÔNG gửi `POST /api/test-attempt` (`admin-preview-dictation-1280.png`) |

### Chỗ lệch phát hiện (0 blocker, 0 major, 2 minor)

1. **[Nhỏ] Vùng chạm chiều ngang của nút token lỗi từ ngắn (`to`, `by`, `I`, `a`) trên bản so sánh nhỏ hơn 44 px** (`src/features/tests/components/dictation-test.tsx:437`):
   - Thực tế: chiều cao đạt `50 px` (`min-h-11`), nhưng chiều rộng chỉ `40 px` (từ `to`) / `41 px` (từ `by`), thiếu 3–4 px so với chuẩn `44 × 44 px` trong `docs/context/design-system.md`.
   - Đề xuất: thêm `min-w-11 justify-center` vào `<button>` token lỗi trên bản so sánh.
2. **[Nhỏ] `textarea` đặt `focus:outline-none` ghi đè viền focus toàn cục màu `tangerine`** (`src/features/tests/components/dictation-test.tsx:367`):
   - Thực tế: khi focus ô nhập chỉ đổi viền sang `focus:border-azure` thay vì giữ outline `3px` màu `tangerine` theo `docs/context/design-system.md`. Focus vẫn dễ thấy nên ở mức nhỏ; có thể bỏ `focus:outline-none` hoặc giữ `focus-visible:outline` để đồng nhất hệ thống.
