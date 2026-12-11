## Báo cáo triển khai · E03-US05

### Các bước đã xong

- **Bước 1 (chưa xác minh được — cần Docker):** Đã sửa `.env.example`, tạo migration `db/migrations/20261211140000_vocab_lookup.sql`, tạo pgTAP test `db/tests/13_vocab_lookup.test.sql`, cập nhật `src/lib/db/types.ts` khớp định dạng `db-types.mjs`. Chưa đánh `[x]` vì cần điều phối viên chạy `npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db` ngoài sandbox.
- **[x] Bước 2:** Tạo `src/features/vocab/lookup.ts` và `src/features/vocab/lookup.test.ts` (8/8 tests đạt).
- **[x] Bước 3:** Tạo `src/features/vocab/lookup-provider.ts` và `src/features/vocab/lookup-provider.test.ts` (6/6 tests đạt).
- **[x] Bước 4:** Mở rộng `src/features/vocab/save.ts`, `src/features/vocab/save.test.ts` (5/5 tests đạt) và tạo `src/features/vocab/lookup-data.ts`.
- **[x] Bước 5:** Tạo `src/app/api/vocab/lookup/route.ts`, `src/app/api/vocab/lookup/route.test.ts` và mở rộng `src/app/api/vocab/route.ts`, `src/app/api/vocab/route.test.ts` (26/26 tests đạt).
- **[x] Bước 6:** Cập nhật `src/content/player.ts`, `src/features/player/components/player-context.tsx`, `src/features/player/components/lesson-player.tsx`, `src/features/player/components/captions.tsx`.
- **[x] Bước 7:** Tạo `src/features/vocab/components/word-lookup.tsx`, mở rộng `src/features/vocab/use-vocab-save.ts`, nối vào `src/features/player/components/learner-player.tsx`, `src/features/listening/components/listen-pass-view.tsx`, `src/features/listening/components/lesson-flow.tsx`.
- **[x] Bước 8:** Cập nhật `src/content/admin.ts`, tạo `src/features/admin/lookup-data.ts`, cập nhật `src/app/admin/lessons/[slug]/captions/page.tsx` và `src/features/admin/components/annotation-editor.tsx`.
- **Bước 9 (chưa xác minh được — cần Docker/mạng):** Đã tạo `tests/e2e/e03-us05-word-lookup.spec.ts` và `scripts/measure-lookup-latency.mjs`. Chưa đánh `[x]` vì cần điều phối viên chạy Playwright E2E và script đo độ trễ ngoài sandbox.

### Ruling

- Ruling: Dùng `Record<string, string | undefined>` thay vì `NodeJS.ProcessEnv` cho tham số `env` tùy chọn ở `lookup.ts` / `lookup-provider.ts` / `lookup-data.ts` — Next.js mở rộng `ProcessEnv` yêu cầu bắt buộc thuộc tính `NODE_ENV`, gây lỗi `tsc` trong unit test truyền object env tối giản — không có rủi ro runtime, vẫn tương thích hoàn toàn với `process.env`.
- Ruling: Định nghĩa `ExtendedVocabSaveState = VocabSaveState & { markSaved(term: string, value: boolean): void }` trong `src/features/vocab/use-vocab-save.ts` thay vì sửa `src/features/vocab/components/vocab-step.tsx` — giữ đúng Bản đồ thay đổi trong `cooking.md` mà vẫn tương thích ngược 100% với `VocabStep` — nếu về sau có component khác chỉ nhập `VocabSaveState` từ `vocab-step.tsx` cần `markSaved` thì có thể chuyển type về một chỗ.
- Ruling: Trong `WordLookupCard`, giữ kết quả preview bằng `useMemo` và gắn khóa `selectionKey` cho `fetchState` để tránh gọi `setState` đồng bộ trong `useEffect` — tuân thủ luật ESLint `react-hooks/set-state-in-effect` của React 19 — không có rủi ro, tránh re-render thừa.
- Ruling: Trong `Captions` khi bật `onSelectRange`, đặt `<span data-s data-e data-active>` bên trong `<button data-word-index>` — giữ tương thích selector `span[data-s]` và `[data-active="true"]` của các test E2E hiện có (`e03-us03-captions.spec.ts`) — không có rủi ro.

### Lệnh xác minh

- `node node_modules/vitest/vitest.mjs run src/features/vocab/lookup.test.ts` → ĐẠT (8/8)
- `node node_modules/vitest/vitest.mjs run src/features/vocab/lookup-provider.test.ts` → ĐẠT (6/6)
- `node node_modules/vitest/vitest.mjs run src/features/vocab/save.test.ts` → ĐẠT (5/5)
- `node node_modules/vitest/vitest.mjs run src/app/api/vocab` → ĐẠT (26/26)
- `node scripts/agents/verify.mjs lint types test` → ĐẠT (`lint`, `types`, `test`)

Cần điều phối viên chạy ngoài sandbox (Docker/mạng):
- `npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db`
- `NOIDI_LOOKUP_FAKE=1 npx playwright test tests/e2e/e03-us05-word-lookup.spec.ts`
- `APP_URL=http://localhost:8050 LOOKUP_COOKIE='...' LOOKUP_MEASURE_MISS=1 node scripts/measure-lookup-latency.mjs` (khi bật `NOIDI_LOOKUP_ENABLED=1`)

### Chặn

Không có mục chặn.

### Ghi chú cho reviewer

- Lưu ý kiểm tra tương thích với `tests/e2e/e03-us03-captions.spec.ts` dòng 57 (`[data-caption-row="2"] > button`): khi bật chế độ chạm từ tra nghĩa trong `LearnerPlayer`, mỗi từ là một `<button>` nên hàng phụ đề chuyển sang `<div>` (tránh lồng `<button>` trong `<button>`, vẫn cho bấm vào khoảng trống/dòng dịch để tua câu). Không sửa `e03-us03-captions.spec.ts` vì nằm ngoài Bản đồ thay đổi; nếu chạy toàn bộ bộ E2E thì cần cập nhật selector dòng 57 của spec đó.
- `getLessonLookupCounts(slug)` gọi `requireAdmin(...)` trước khối `try/catch` để không nuốt `NEXT_REDIRECT`, còn lỗi DB trong `withUser` được bắt và trả `[]` để không làm hỏng tab Chú thích.

## Kiểm tra UI

> Thực hiện bằng Playwright Chromium (`NOIDI_LOOKUP_FAKE=1 npm run dev`, do `noidi_playwright` MCP yêu cầu `/opt/google/chrome/chrome` chưa cài trên máy). Đã đóng trình duyệt và tắt dev server sau khi kiểm tra.

| Màn hình / Trạng thái | Khổ (px) | Ảnh chụp | Kết quả |
| --- | --- | --- | --- |
| `/lesson/standup-delay-b1/learn` — thẻ tra từ đã duyệt (`finished`) | 375×812 | `docs/work/E03-US05/screens/learn-approved-375.png` | **Đạt** — nhãn `Đã duyệt` (`bg-good/15 text-good`), không che thanh tua, nút đóng `44×44`, nút hành động cao `44 px`, không tràn ngang, 0 lỗi console/network |
| `/lesson/standup-delay-b1/learn` — thẻ tra từ đã duyệt (`finished`) | 768×1024 | `docs/work/E03-US05/screens/learn-approved-768.png` | **Đạt** — thẻ rộng khớp player (`656 px`), không tràn ngang, 0 lỗi console/network |
| `/lesson/standup-delay-b1/learn` — thẻ tra từ đã duyệt (`finished`) | 1280×800 | `docs/work/E03-US05/screens/learn-approved-1280.png` | **Đạt** — thẻ rộng khớp player (`720 px`), không tràn ngang, 0 lỗi console/network |
| `/lesson/standup-delay-b1/learn` — thẻ tra từ tự động (`Yesterday`) | 375×812 | `docs/work/E03-US05/screens/learn-auto-375.png` | **Đạt** — nhãn `Tự động` (`bg-sun/60 text-ink`), IPA, nghĩa tiếng Việt, `lang="en"`, không tràn ngang, 0 lỗi console/network |
| `/lesson/standup-delay-b1/learn` — thẻ tra từ tự động (`Yesterday`) | 768×1024 | `docs/work/E03-US05/screens/learn-auto-768.png` | **Đạt** — bố cục, màu token, chữ tiếng Việt đúng UI spec, 0 lỗi console/network |
| `/lesson/standup-delay-b1/learn` — thẻ tra từ tự động (`Yesterday`) | 1280×800 | `docs/work/E03-US05/screens/learn-auto-1280.png` | **Đạt** — bố cục, màu token, chữ tiếng Việt đúng UI spec, 0 lỗi console/network |
| `/lesson/standup-delay-b1/learn` — chọn cụm bàn phím (`Shift+ArrowRight` + `Enter`) & `Escape` | 375×812 | `docs/work/E03-US05/screens/learn-phrase-375.png` | **Đạt** — hiện `Tự động` + `· AI theo ngữ cảnh`, viền focus `tangerine` rõ, `Escape` đóng thẻ và trả focus đúng về nút từ `Yesterday` |
| `/admin/lessons/standup-delay-b1/captions` | 375×812 | `docs/work/E03-US05/screens/admin-captions-375.png` | **Đạt (trạng thái rỗng cục bộ)** — bài `standup-delay-b1` không có thư mục `content/lessons/` cục bộ nên hiển thị đúng `StateNotice` tiếng Việt, không tràn ngang, 0 lỗi console/network |
| `/admin/lessons/standup-delay-b1/captions` | 1280×800 | `docs/work/E03-US05/screens/admin-captions-1280.png` | **Đạt (trạng thái rỗng cục bộ)** — bố cục sidebar + breadcrumb + thông báo cân đối, không tràn ngang, 0 lỗi console/network |

**Ghi chú nhỏ (không chặn):**
- Định dạng IPA giữa dữ liệu seed vocab đã duyệt (`ˈfɪnɪʃt`, không có `/.../`) và kết quả tra tự động (`/ˈjestərdeɪ/`, có `/.../`) chưa đồng nhất dấu gạch chéo (thuộc dữ liệu seed, không phải lỗi component).


## Sửa theo review vòng 1

### Các bước đã xong

- **#1 [blocker]:** Lưu khoảng audio toàn câu (`sentenceStartMs`/`sentenceEndMs` cho `selection`, `seg.startMs`/`seg.endMs` cho `card`) vào `vocab_item.start_ms/end_ms` tại `src/app/api/vocab/route.ts`, cập nhật unit test `src/app/api/vocab/route.test.ts` và E2E `tests/e2e/e03-us05-word-lookup.spec.ts`.
- **#2 [major]:** Tách `LookupStatsSection` trong `src/features/admin/components/annotation-editor.tsx`, thêm `getLessonLookupOverview(slug)` trong `src/features/admin/lookup-data.ts`, luôn hiển thị bảng thống kê lượt tra trên `src/app/admin/lessons/[slug]/captions/page.tsx` kể cả khi chưa có gói local/chưa `aligned`; bỏ `if (await heading.isVisible())` và assert bắt buộc trong E2E admin.
- **#3 [major]:** Chuẩn hóa `saveTerm` theo `card.term` khi khớp vocab duyệt ở biến thể `selection`, dọn dòng trùng khác hoa/thường trước upsert và dùng `lower(term) = lower($3)` khi xóa ở biến thể `card`; bổ sung unit test `"Finished"` vs `"finished"`.
- **#4 [major]:** Giữ `requestId` ổn định theo `(segmentId, fromWord, toWord)` trong `src/features/vocab/components/word-lookup.tsx` để bấm **Thử lại** giữ idempotency của `record_vocab_lookup`; bổ sung ca E2E đóng thẻ bằng `Escape` lúc đang loading rồi nhả response xác nhận thẻ không tự mở lại.
- **#5 [minor]:** Mở rộng `scripts/measure-lookup-latency.mjs` sinh 30 tổ hợp phân biệt cho `cache_miss` và xử lý quota 20 miss/phút (hỗ trợ `LOOKUP_COOKIE_2` hoặc nghỉ sang phút mới).
- **#6 [minor]:** Thêm `aria-live="polite"` cho dòng gợi ý trong `src/features/player/components/captions.tsx`.
- **#7 [nit]:** Ở chế độ `preview` của `WordLookupCard`, chọn thẻ `approvedVocab` có `Math.abs((c.startMs ?? wordStartMs) - wordStartMs)` nhỏ nhất.

### Lệnh xác minh

- `node scripts/agents/verify.mjs lint types test` → ĐẠT (`lint`, `types`, `test`)
