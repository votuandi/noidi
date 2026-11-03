---
id: E00-US01
verdict: approved
round: 1
reviewer: claude
updated: 2026-11-03
---

# Review · E00-US01 · vòng 1

## Tóm tắt

Phần code đạt AC 1 và AC 2. Schema khớp cooking về cấu trúc: so sau khi bỏ mọi `description` thì không lệch gì. `check.mjs` bắt được kiểu lệch và fixture sai trở thành hợp lệ. Ajv và Python cho cùng tập `path` lỗi trên cả 12 fixture và trên `null`, `[]`. CLI trả đúng mã 0/1/2. Không có blocker hay major. AC 3 và AC 4 cần project Vercel nên chưa kiểm được. Phải kiểm hai AC này trước khi đánh `done`. Rủi ro chính: CI không chạy `next build`, nên khi chưa nối Vercel thì không có gì kiểm build trên PR.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1. Giữ app ở gốc; thêm `packages/lesson-schema/`, `pipeline/`; README có lệnh chạy toàn bộ ở local | đạt | Diff không đụng `src/**` hay `next.config.ts`. Đã có `packages/lesson-schema/` và `pipeline/`. README `README.md:7-27` có `npm install`, `uv --directory pipeline sync`, `npm run dev`, `npm run check`, bảng lệnh. `npm run check` = `verify.mjs lint types test schema pipeline` (`package.json:21`) |
| 2. CI báo lỗi trên PR khi lint, kiểu, unit test, schema lỗi; không merge khi CI đỏ (quy tắc) | đạt | `.github/workflows/ci.yml:26-34` (job `web`: lint, typecheck, test, schema:check) và `:51` (job `pipeline`: pytest). Chạy trên `pull_request` và push `main`. PR #2: `web` pass 1m29s, `pipeline` pass 11s. Đã thử trên bản sao tạm: `check.mjs` trả mã 1 khi `focus.maxItems` 2→3 (kiểu lệch) và khi fixture sai bị vá thành hợp lệ. Quy tắc ghi ở `README.md` (mục CI và triển khai), `docs/context/conventions.md` (mục Git), `.github/pull_request_template.md` (Trước khi merge). Chưa có PR nháp làm CI đỏ thật (xem #1) |
| 3. Mỗi PR có link preview; không có khóa bí mật | không kiểm được (preview) · đạt (secret) | Chưa có project Vercel nên PR #2 không có status Vercel. Quét secret: `git grep -nIE "(sk-…\|AKIA…\|-----BEGIN … PRIVATE KEY\|ghp_…\|eyJhbGciOi)"` không ra gì. File `.env*` duy nhất được track là `.env.example`, chỉ có chú thích |
| 4. `main` tự triển khai production; quay về bản trước bằng một thao tác | không kiểm được | Cần project Vercel và merge. Cách Instant Rollback đã ghi ở `README.md` (mục CI và triển khai) |
| Kỳ vọng: push → preview < 5 phút | không kiểm được | Thiếu Vercel. Riêng CI xong trong khoảng 1,5 phút |

## Lệnh xác minh

`node scripts/agents/verify.mjs` (Node 24.22.2) cho 6 dòng `ĐẠT`, mã 0.

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt |
| types | đạt |
| test | đạt (Vitest: 1 đúng + 11 sai + 3 không phải object = 15) |
| schema | đạt (3 dòng `ĐẠT`) |
| pipeline | đạt (pytest: 16 test) |
| build | đạt |

Kiểm tra tay thêm:

- `noidi validate`:
  - fixture đúng → 0
  - file bản vá (không phải bài học) → 1, liệt kê 15 lỗi
  - `{` → 2
  - file có BOM → 2
  - file không tồn tại → 2
  - thư mục → 2
  - không tham số → 2, in help
- So `path` lỗi giữa Ajv và Python trên cùng dữ liệu đã vá (12 fixture, `null`, `[]`): khớp hết.
- Fixture đúng `standup-delay-b1.json` nhất quán dù schema không bắt buộc:
  - Câu liên tục, `durationMs` = `endMs` của `s6`.
  - Số từ trong `words` khớp `text`.
  - `vocab`, `mcq`, `gaps` trỏ đúng từ và mốc thời gian.
  - 6 `kind` của gap đều có.
  - `sample` 48 từ.
- `ajv@8.20.0` nằm trong `packages/lesson-schema/node_modules` (gốc có `ajv@6` của ESLint). `check.mjs` và `index.ts` resolve đúng bản 8.

### Các thay đổi lệch cooking (đều hợp lý)

- **`vite@^8.3.5`:** là peer dependency của Vitest 5, thiếu thì Vitest không khởi động. Đã ghi vào cooking mục 2.
- **`verify.mjs` thêm `-p no:cacheprovider` và `--basetemp` riêng:** chỉ ảnh hưởng bước `pipeline` của `verify.mjs`. Có chú thích lý do (`scripts/agents/verify.mjs:51-53`). Thư mục tạm được dọn sau khi chạy.
- **Chuyển `description` cạnh `$ref` lên object cha:** đúng, vì draft-07 bỏ qua mọi từ khóa cạnh `$ref`, và các description đó làm sinh alias thừa (`NonEmptyText1…`). Cấu trúc schema không đổi. Chỉ mất chú thích JSDoc ở từng trường, nay gộp vào chú thích của interface.
- **`astral-sh/setup-uv@v10.3.3`:** ghim bản đầy đủ chặt hơn ghim tag major, không có hại.

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa |
| --- | --- | --- | --- | --- | --- |
| 1 | minor | `docs/work/E00-US01/cooking.md:802` (mục 8, AC 2) | Cooking yêu cầu mở PR nháp làm hỏng lần lượt lint, kiểu, test, schema, pytest để thấy job đỏ. Chưa có bằng chứng đã làm. AC 2 đạt dựa trên cấu hình CI và mã thoát kiểm ở local. | Mở một PR nháp có lỗi lint và lỗi schema (đủ để thấy `web` đỏ), thêm một test pytest fail (`pipeline` đỏ). Ghi link run vào `pr-body.md`, rồi đóng PR và xóa nhánh. | điều phối viên |
| 2 | minor | `.github/workflows/ci.yml:15-35` | CI cố ý không chạy `next build` vì trông vào Vercel. Nhưng Vercel chưa nối (AC 3, 4 đang chờ), nên hiện chưa có gì kiểm build trên PR. Một PR làm hỏng build vẫn xanh. | Nối Vercel trước khi merge PR này hoặc story kế tiếp. Nếu chưa nối được thì tạm thêm bước `npm run build` vào job `web`. | điều phối viên |
| 3 | nit | `pipeline/tests/test_validate.py:12`, `:21`, `:33-34` | Test import thẳng `from conftest import FIXTURES`, cách pytest khuyên tránh. `test_valid_fixtures` lặp trong một test thay vì `parametrize`. `test_invalid_fixture` đọc lại cả 12 file cho mỗi ca. | Chuyển `FIXTURES`, `apply_patch`, hàm đọc fixture sang `tests/fixtures_util.py`. Parametrize trực tiếp bằng danh sách đã vá lúc collect. | implementer (story sau) |
| 4 | nit | `pipeline/tests/conftest.py:12-35` | `apply_patch` không hoàn toàn cùng nghĩa với `applyPatch` (`packages/lesson-schema/scripts/fixtures.mjs:16`). Python chấp nhận chỉ số âm (`-1`). Lỗi cha không tồn tại ném `KeyError`/`IndexError` thay vì thông báo rõ. Bản vá thiếu `set`/`remove` thì cả hai bên đều ném lỗi khó hiểu. | Kiểm tra chỉ số là số nguyên không âm, ném `ValueError` cùng thông báo như bản JS. Mặc định `set` = `{}`, `remove` = `[]` ở cả hai bên. | implementer (story sau) |
| 5 | nit | `package.json:20`, `README.md:26` | `npm run pipeline:test` không dùng `-p no:cacheprovider` và `--basetemp` như `verify.mjs`. Trên máy đã chạy sandbox Codex, lệnh này có thể lỗi `Access is denied` trong khi `npm run check` đạt. | Thêm một dòng vào `docs/agents/setup.md`: gặp lỗi quyền thì xóa `pipeline/.pytest_cache` và `%TEMP%\pytest-of-<user>`, hoặc dùng `npm run check`. | điều phối viên |
| 6 | nit | `vitest.config.mts:6` | `include` chỉ có `*.test.ts`, nên test component `*.test.tsx` ở các story UI sau sẽ bị bỏ qua mà không báo. Đúng như cooking nên không tính là lỗi. | Khi story đầu tiên có test component: thêm `src/**/*.test.tsx` và môi trường DOM. | story sau |
| 7 | nit | `docs/work/E00-US01/implement-report.md:88` | Dòng về `setup-uv@v10.3.3` đang nằm dưới mục **Kiểm tra UI**. | Chuyển lên mục **Xử lý trong lúc implement**. | điều phối viên |

Không có blocker hay major.

### Việc còn lại trước khi đánh `done`

- AC 3 và AC 4: nối Vercel. Xác nhận PR có link preview và production deploy từ `main`, thử Instant Rollback rồi promote lại. Đo thời gian từ push đến khi có preview.

## Kiểm tra UI

Không áp dụng (story không có UI).

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| — | — | — | — | Không có UI |

## Cập nhật sau vòng 1 (điều phối viên, 2026-11-03)

**Đổi phạm vi (bạn quyết định):** giai đoạn đầu chỉ chạy local.

- AC "mỗi PR có link preview" và AC "`main` tự triển khai production, quay về bản trước" chuyển sang epic mới **E08 Triển khai**:
  - [E08-US01](../../plan/stories/E08-US01.md): staging, gồm preview mỗi PR và Supabase staging, sprint S3.
  - [E08-US02](../../plan/stories/E08-US02.md): production và rollback, sprint S6.
- E00-US01 giữ phần "không có khóa bí mật trong repo".
- Đã cập nhật `04-epics.md`, `05-roadmap.md`, E00-US03 (bước đẩy migration), README và `architecture.md`.

**Phát hiện #1 (minor, CI không build):** đã sửa. Job `web` thêm bước `npm run build` (`.github/workflows/ci.yml:35-36`); plan ghi quyết định 12.

**Phát hiện #2 (minor, chưa có bằng chứng CI đỏ):** đã thử trên PR nháp #3 (đã đóng, đã xóa nhánh). Mỗi ca là một commit làm hỏng đúng một chỗ:

| Ca | Kết quả CI |
| --- | --- |
| Lint (`react-hooks/rules-of-hooks`) | `web` đỏ ở bước Lint |
| Kiểu (gán chuỗi cho `number`) | `web` đỏ ở bước Kiểm tra kiểu |
| Unit test (`expect(1).toBe(2)`) | `web` đỏ ở bước Unit test |
| Schema (`focus.maxItems` 2→3, không sinh lại kiểu) | `web` đỏ ở bước Kiểm tra schema |
| Build (page ném lỗi khi prerender) | `web` đỏ ở bước Build |
| Pytest (`assert 1 == 2`) | `pipeline` đỏ ở bước Pytest, `web` xanh |

PR #2 sau khi thêm build: `web` và `pipeline` xanh.

**Minor và nit đã sửa:**

- Vitest gom thêm `*.test.tsx`.
- Dòng ghi lệch mục trong `implement-report.md` đã chuyển về đúng chỗ.

**Còn lại (nit, để story sau):**

- `npm run pipeline:test` không có cờ né lỗi quyền giữa user sandbox và user thật.
- `apply_patch` của Python nhận chỉ số âm.
- Test import thẳng `conftest`.

### AC sau khi đổi phạm vi

| AC | Kết quả |
| --- | --- |
| 1. App ở gốc; có `packages/lesson-schema/`, `pipeline/`; README có lệnh chạy toàn bộ | đạt |
| 2. CI báo lỗi khi lint, kiểu, unit test, schema lỗi; không merge khi CI đỏ | đạt; PR #3 chứng minh đủ 6 ca đỏ |
| 3. Không có khóa bí mật trong repo | đạt |
| Kỳ vọng: push → CI xong < 5 phút | đạt (khoảng 2–3 phút khi có build) |

**Verdict giữ nguyên: approved.**
