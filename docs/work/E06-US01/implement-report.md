
## Báo cáo triển khai · E06-US01 (2026-12-19)

### Các bước đã xong

- [x] **Bước 1 — Migration DB, pgTAP và kiểu DB**: tạo `db/migrations/20261219160000_speech_scoring.sql`, tạo pgTAP `db/tests/16_speech_scoring.test.sql` (20 assertions), cập nhật `src/lib/db/types.ts` khớp 100% quy tắc `db/scripts/db-types.mjs`.
- [x] **Bước 2 — Kiểu chuẩn, chuẩn hóa IPA, parser/encoder WAV và Speech Token**: tạo `src/lib/scoring/types.ts`, `phonemes.ts` (+ `.test.ts`), `wav.ts` (+ `.test.ts`), `token.ts` (+ `.test.ts`).
- [x] **Bước 3 — Adapter Azure, Adapter Fake, Quota server và Client Adapter**: tạo `src/lib/scoring/azure.ts` (+ `.test.ts`), `fake.ts` (+ `.test.ts`), `quota.ts` (+ `.test.ts`), `index.ts`, `client.ts` (+ `.test.ts`).
- [x] **Bước 4 — API routes**: tạo `POST /api/speech-token`, `POST /api/speech-assess`, `POST /api/dev/spike-recording` kèm unit test cho cả 3 route.
- [x] **Bước 5 — Admin**: cập nhật `src/features/admin/ai-settings.ts` (+ `.test.ts`), `src/app/admin/settings/ai/actions.ts` (+ `.test.ts`), `src/features/admin/components/ai-settings-client.tsx`, `src/features/admin/data.ts`, `src/app/admin/dashboard/page.tsx`, `src/content/admin.ts`.
- [x] **Bước 6 — Trang dev `/dev/scoring`, bộ ghi WAV 16 kHz mono và tài liệu**: tạo `src/features/scoring/recorder.ts`, `src/app/dev/scoring/page.tsx`, `src/app/dev/scoring/scoring-dev-client.tsx`, cập nhật `.env.example` và `docs/context/architecture.md`.

### Lệnh xác minh

- `node scripts/agents/verify.mjs types` → ĐẠT
- `node node_modules/vitest/vitest.mjs run src/lib/scoring/phonemes.test.ts src/lib/scoring/wav.test.ts src/lib/scoring/token.test.ts` → ĐẠT (3 files, 12 tests)
- `node node_modules/vitest/vitest.mjs run src/lib/scoring/` → ĐẠT (7 files, 24 tests)
- `node node_modules/vitest/vitest.mjs run src/app/api/speech-token/ src/app/api/speech-assess/ src/app/api/dev/spike-recording/` → ĐẠT (3 files, 12 tests)
- `node node_modules/vitest/vitest.mjs run src/features/admin/ai-settings.test.ts src/app/admin/settings/ai/actions.test.ts` → ĐẠT (2 files, 21 tests)
- `node scripts/agents/verify.mjs lint types test` → ĐẠT (`lint`, `types`, `test` đều 0 lỗi)

### Chặn

*(Không có mục nào bị chặn.)*

### Ghi chú cho reviewer

- **DB verification ngoài sandbox**: `src/lib/db/types.ts` đã được cập nhật khớp chính xác thứ tự bảng và kiểu của `db/scripts/db-types.mjs` (`speech_provider`, `speech_daily_limit_seconds` trong `ai_setting`, và bảng `speech_usage_log`). Điều phối viên chạy `npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db` và `node scripts/agents/verify.mjs build` ngoài sandbox ở Pha 3c.
- **Ruling**: Dùng `usePrefersReducedMotion()` theo `window.matchMedia("(prefers-reduced-motion: reduce)")` kèm Tailwind `motion-reduce:animate-none` thay vì import thêm thư viện ngoài cho `/dev/scoring` — giữ đúng ràng buộc không thêm gói mới — nếu cần spring animation phức tạp về sau ở màn shadowing người học (E05) có thể dùng chung hook hoặc Motion có sẵn.
- **Ruling**: Dùng import tương đối trong 3 API route mới và file test của chúng — vì Vitest trong repo chưa cấu hình path alias `@/` nên import tương đối giúp cả Next.js lẫn Vitest chạy đồng nhất — không ảnh hưởng runtime hay build.


## Kiểm tra UI

- **Môi trường**: `http://localhost:8050` (`NOIDI_SPEECH_FAKE=1 NOIDI_LLM_FAKE=1`), đăng nhập tài khoản quản trị `admin-ui@noidi.local` qua link xác nhận `/auth/confirm` từ Mailpit (`http://127.0.0.1:55080`).
- **Công cụ**: MCP `noidi_playwright` báo thiếu Chrome hệ thống (`/opt/google/chrome/chrome`), nên đã chạy kiểm tra bằng Playwright Chromium có sẵn trong dự án (`node_modules/playwright`) và đóng trình duyệt sau khi hoàn tất.
- **Console / Network**: `0` lỗi console, `0` uncaught page error, `0` request HTTP 5xx trên toàn bộ 3 màn hình và 3 kích thước.

### Kết quả từng màn hình × kích thước

| Màn hình | 375×812 (mobile) | 768×1024 (tablet) | 1280×800 (desktop) | Ảnh chụp |
| --- | --- | --- | --- | --- |
| `/admin/settings/ai` | ĐẠT (`scrollWidth 375 / 375`, không tràn) | ĐẠT (`scrollWidth 768 / 768`, không tràn) | ĐẠT (`scrollWidth 1280 / 1280`, không tràn) | `screens/admin-settings-ai-{375,768,1280}.png` |
| `/admin/dashboard` | ĐẠT (`scrollWidth 375 / 375`, không tràn) | ĐẠT (`scrollWidth 768 / 768`, không tràn) | ĐẠT (`scrollWidth 1280 / 1280`, không tràn) | `screens/admin-dashboard-{375,768,1280}.png` |
| `/dev/scoring` | **LỆCH — tràn ngang** (`scrollWidth 469 > clientWidth 375`, +94 px) | ĐẠT (`scrollWidth 768 / 768`, không tràn) | ĐẠT (`scrollWidth 1280 / 1280`, không tràn; tab Spike `1280 / 1280`) | `screens/dev-scoring-{375,768,1280}.png`, `screens/dev-scoring-spike-1280.png` |

### Kiểm tra chức năng & nhãn theo UI spec

- **`/admin/settings/ai`**:
  - Có đủ khối **Chấm phát âm** (chọn **Nhà cung cấp chấm phát âm**, ô **Giới hạn giây chấm / người / ngày**, nút **Lưu cài đặt chấm phát âm**).
  - Chọn `fake` (**Bộ chấm giả lập (offline / e2e)**), đặt giới hạn `30` giây/ngày, bấm Lưu → hiện thông báo `Đã lưu cài đặt chấm phát âm.` và ghi dòng `Chấm phát âm · azure:300s → fake:30s · admin-ui@noidi.local` trong bảng **Lịch sử đổi model chấm**.
  - **Lỗi nhỏ quan sát được**: ở lần lưu đổi nhà cung cấp đầu tiên (`azure` → `fake`), ngay sau khi server action trả về (trước khi tải lại trang), dropdown `<select>` hiển thị lại nhãn `Azure Speech (ADR 0002)` dù DB đã lưu `fake:30s`; tải lại trang (`reload`) thì dropdown hiển thị đúng `Bộ chấm giả lập (offline / e2e)` (do `<select>` chưa đồng bộ state sau khi form reset).
- **`/admin/dashboard`**:
  - Có mục **Chấm phát âm** với đủ 3 thẻ: **Giây đã chấm hôm nay** (`0 s`), **Người chạm giới hạn hôm nay** (`0`), **Độ trễ p95 chấm phát âm (7 ngày)** (`—`).
- **`/dev/scoring`**:
  - Hiển thị thanh hạn mức hôm nay `0 / 30 s (còn 30 s)`, đủ 2 tab **Thử chấm câu** và **40 bản Spike (0/40)** (khớp `cooking.md`), cùng bộ điều khiển **Ghi âm**, **Chấm điểm**, **Nạp WAV 16 kHz** và khung **Nghe lại bản ghi**.
  - Chuyển sang tab **40 bản Spike (0/40)** → hiện tiến độ `0 / 40 bản đã ghi`, đủ 20 câu (`s01`–`s20`) từ `spikes/pronunciation/data/sentences.json` kèm lỗi dự định (`planned_errors[].note`).

### Lỗi UI cần sửa

1. **Tràn ngang trên `/dev/scoring` ở 375×812 (`scrollWidth = 469 > clientWidth = 375`, +94 px)**: thẻ `<select>` chọn câu mẫu (`s01 · Yesterday I fixed the login bug on the staging s...`) tràn ra khỏi khung card và viewport sang bên phải (xem `screens/dev-scoring-375.png`). Cần thêm `w-full max-w-full min-w-0` cho `<select>` và/hoặc container cha.
2. **Hiển thị chuỗi `"null:"` ở tab 40 bản Spike trên `/dev/scoring`**: với các câu lỗi nhịp điệu toàn câu có `word: null` (`s04`, `s09`, `s12`, `s15`), UI đang in `null: đọc rời từng từ, ngắt sau mỗi từ` (xem `screens/dev-scoring-spike-1280.png`). Nên ẩn tiền tố khi `word` rỗng/`null` (ví dụ chỉ in `note` hoặc `Toàn câu: ...`).
3. **Dropdown `Nhà cung cấp chấm phát âm` trên `/admin/settings/ai` bị reset hiển thị về giá trị cũ ngay sau khi lưu đổi provider lần đầu** (chỉ đúng lại sau khi reload trang).

### Kết luận

- **LỆCH (chưa đạt hoàn toàn)**: 0 lỗi console, 0 lỗi 500, `/admin/dashboard` đạt hoàn toàn 3/3 kích thước, `/admin/settings/ai` đạt bố cục 3/3 kích thước (1 lỗi nhỏ đồng bộ `<select>` sau lần lưu đầu), nhưng `/dev/scoring` bị **tràn ngang (+94 px) ở mobile 375×812** và in chữ **`null:`** ở 4 câu lỗi nhịp điệu trong tab 40 bản Spike.


### Cập nhật kiểm tra lại sau khi sửa (2026-12-19)

- Đăng nhập `admin-ui-2@noidi.local` trên `http://localhost:8050`, kiểm tra lại cả 3 điểm đã sửa và chụp lại ảnh (`screens/dev-scoring-375.png`, `screens/dev-scoring-spike-1280.png`):
  1. **`/dev/scoring` (375×812)**: **ĐẠT** — `scrollWidth 375 / clientWidth 375` (hết tràn ngang hoàn toàn, `<select>` rút gọn gọn trong khung card).
  2. **`/dev/scoring` tab `40 bản Spike (0/40)` (1280×800)**: **ĐẠT** — không còn chuỗi `null:`, cả 4 câu lỗi nhịp điệu (`s04`, `s09`, `s12`, `s15`) hiển thị đúng `Cả câu: đọc rời từng từ, ngắt sau mỗi từ`, `scrollWidth 1280 / 1280`.
  3. **`/admin/settings/ai` khối Chấm phát âm**: **ĐẠT** — đổi nhà cung cấp `fake` → `azure` → `fake` và bấm Lưu, `<select>` giữ nguyên đúng giá trị vừa chọn ngay sau khi lưu (không reset về giá trị cũ).
- **Console / Network**: `0` lỗi console, `0` page error, `0` request HTTP 5xx.
- **Kết luận cuối**: **ĐẠT** toàn bộ 3 màn hình × 3 kích thước (375 / 768 / 1280 px).
