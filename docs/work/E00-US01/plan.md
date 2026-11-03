---
id: E00-US01
status: approved
updated: 2026-11-01
---

# Plan · E00-US01 · Khởi tạo dự án và triển khai tự động

## 1. Hiểu story

Bạn là người vận hành duy nhất của NóiĐi và cần một nền tảng để mỗi thay đổi tự được kiểm tra và có bản xem thử. Sau story này, mỗi PR có CI (lint, kiểu, unit test, schema bài học) và link preview Vercel; merge vào `main` thì production tự triển khai, lỗi thì quay về bản trước bằng một thao tác. Repo cũng có sẵn `packages/lesson-schema/` (hợp đồng dữ liệu bài học) và `pipeline/` (khung CLI Python) để các story sau dùng. Story này không thêm tính năng cho người học.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `package.json` | Script `dev`, `build`, `start`, `lint`; chưa có `workspaces`, chưa có test | Thêm workspaces và các script kiểm tra |
| `tsconfig.json`, `eslint.config.mjs` | `include` quét `**/*.ts`; ESLint quét toàn repo | Phải loại `pipeline/` (`.venv` có thể chứa file `.ts`/`.js`) |
| `scripts/agents/verify.mjs` | Bước `lint`, `types`, `test`, `build`; `test` bỏ qua khi chưa có Vitest | Thêm bước `schema` |
| `.github/` | Chỉ có `pull_request_template.md`; chưa có workflow | Thêm `workflows/ci.yml`, thêm ô "CI xanh" vào mẫu PR |
| `.gitignore` | Đã bỏ qua `.vercel`, `.env*`, cho phép `.env.example` | Thêm `.venv`, cache Python |
| `README.md` | Lệnh chạy local cơ bản | Thêm lệnh chạy toàn bộ, cài `uv`, CI, deploy, rollback |
| `docs/context/architecture.md`, `conventions.md` | Ghi "chưa có test, CI, pipeline" | Cập nhật hiện trạng và bảng lệnh |
| `docs/plan/02-content-plan.md` mục 5, 8 | Định nghĩa `lesson.json` và luật bài test | Nguồn để viết JSON Schema |

Baseline ngày 2026-11-01: lint, types, build đều đạt. Repo `votuandi/noidi` private, gói free; chưa có secret, webhook hay dấu vết Vercel. Máy có Node 20.20, npm 10.8, Python 3.10.1, chưa có `uv` và Vercel CLI.

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | "CI chặn merge" thế nào khi GitHub trả 403 cho branch protection và rulesets? | Giữ gói free, chặn bằng kỷ luật: CI báo đỏ trên PR, không merge khi đỏ. AC 2 sửa theo nghĩa này | Bạn |
| 2 | Kết nối Vercel bằng cách nào? | Dùng Vercel MCP chính thức với Git integration; bạn thêm MCP và đăng nhập, Claude tạo project | Bạn |
| 3 | Lesson schema làm đến đâu? | Đầy đủ cho `lesson.json` gồm 4 loại bài test, có fixture đúng/sai, sinh kiểu TS. Kiểu Python hoãn tới story pipeline đầu tiên cần dùng | Bạn |
| 4 | `pipeline/` làm ở mức nào? | Khung chạy được: Python 3.12, `uv`, Typer, lệnh `validate`, pytest trong CI | Bạn |
| 5 | Có tạo Supabase staging/production trong story này không? | Không. Roadmap dòng 106 có nhắc, nhưng AC không có, E00-US03 phụ trách DB và `docs/agents/setup.md` ghi Supabase bắt đầu từ E00-US03 | Suy ra từ story, E00-US03, setup.md |
| 6 | Tổ chức package thế nào? | npm workspaces (`packages/*`), giữ npm và app ở gốc. Tên gói `@noidi/lesson-schema` | Suy ra từ `package-lock.json`, AC 1 |
| 7 | CI có chạy `next build` không? | Không. Vercel đã build ở mỗi PR và có status riêng; chạy lại trong CI chỉ tốn phút và làm chậm phản hồi | Suy ra từ mục tiêu dưới 5 phút |
| 8 | Lệnh chạy toàn bộ ở local là gì? | `npm run check`: lint, kiểu, unit test, schema, pytest. Thiếu `uv` thì báo lỗi rõ cách cài | Suy ra từ AC 1 |
| 9 | Dùng thư viện nào cho schema? | `ajv` để kiểm tra, `json-schema-to-typescript` để sinh kiểu, `vitest` cho unit test; Python dùng `typer`, `jsonschema`, `pytest` | Suy ra từ `03-software-plan.md` mục 2, conventions |
| 10 | Vitest 5 cần Node ≥ 22.12; máy đang chạy Node 20.20, bản đã hết hỗ trợ (phát hiện ở pha 2) | Lên Node 24 LTS ở local, CI và Vercel; ghi `engines` và `.nvmrc` | Bạn |
| 11 | Có triển khai Vercel trong story này không? (phát hiện ở pha 4: phiên chưa nối Vercel MCP) | Không. Giai đoạn đầu chỉ chạy local. AC preview chuyển sang E08-US01 (staging: preview mỗi PR + Supabase staging, S3); AC production và rollback chuyển sang E08-US02 (S6) | Bạn |
| 12 | Không có Vercel thì ai kiểm tra build trên PR? | CI job `web` thêm `npm run build` (thay quyết định 7) | Review vòng 1 |

## 4. Phạm vi

**Trong phạm vi:**

- npm workspaces và script `typecheck`, `test`, `schema:check`, `schema:generate`, `check`.
- Vitest ở gốc.
- `packages/lesson-schema/`: JSON Schema, kiểu TS sinh tự động, fixture đúng/sai, kiểm tra kiểu sinh ra không lệch schema.
- `pipeline/`: dự án `uv`, lệnh `validate <lesson.json>` dùng chung schema, pytest.
- `.github/workflows/ci.yml` cho PR và push lên `main`.
- Project Vercel gắn repo: preview cho mỗi PR, production từ `main`.
- README, tài liệu context, mẫu PR, `verify.mjs`.
- Sửa AC 2 của story theo quyết định 1.

**Ngoài phạm vi:**

- Supabase, migration, seed (E00-US03).
- Chuyển landing vào `src/app/(marketing)/`, thêm tính năng hoặc UI.
- Playwright E2E, PWA, Sentry, PostHog.
- Sinh kiểu Python từ schema; các lệnh sản xuất nội dung của pipeline (E01).
- Luật kiểm tra chéo của bài test, ví dụ đáp án phải nằm trong transcript. JSON Schema chỉ kiểm tra cấu trúc.
- Tên miền riêng, thanh toán Vercel, nâng gói GitHub.
- Sửa dòng 106 của roadmap.

## 5. Giải pháp

App Next.js giữ nguyên ở gốc và thêm npm workspaces cho `packages/lesson-schema`. File JSON Schema là nguồn chuẩn duy nhất: TS sinh kiểu từ đó và commit vào repo, Python đọc trực tiếp file đó. CI sinh lại kiểu rồi so với bản đã commit nên schema và kiểu không lệch nhau âm thầm.

GitHub Actions lo chất lượng với hai job: `web` và `pipeline`. Vercel Git integration lo triển khai: preview, gắn link vào PR, production từ `main`, rollback bằng Instant Rollback. Không có token Vercel nào trong repo hay trong GitHub Secrets.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| GitHub Pro hoặc repo public để có branch protection | Bạn chọn giữ free |
| Deploy bằng GitHub Actions + `VERCEL_TOKEN` | Thêm một khóa phải quản lý và phải tự viết comment preview |
| Chuyển sang pnpm hoặc Turborepo | Vượt nhu cầu của một app và một package; đổi công cụ không có lợi rõ ràng |
| Viết schema bằng Zod rồi xuất JSON Schema | Python phải đọc được nguồn chuẩn; kế hoạch đã chọn JSON Schema |
| `venv` + `pip` | Bạn chọn `uv`; `uv` có lockfile và tự tải Python 3.12 |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** không đổi DB. Hợp đồng mới là `lesson.schema.json` theo `02-content-plan.md` mục 5 và 8.
- **API / server:** không có route mới.
- **UI:** không có. Preview và production hiển thị landing page hiện tại.
- **Dịch vụ ngoài, biến môi trường:**
  - GitHub Actions: có sẵn, không cần secret.
  - Vercel: bạn đã chọn MCP nhưng chưa kết nối. Bạn cần chạy `claude mcp add --transport http vercel https://mcp.vercel.com`, đăng nhập qua `/mcp`, và cấp cho Vercel quyền đọc repo `votuandi/noidi` nếu được hỏi. Claude dùng `create_git_project` trong phiên mới trước pha 4.
  - Không thêm biến môi trường nào; `.env.example` tạo mới với ghi chú chưa có biến.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| 1. Giữ app ở gốc; thêm `packages/lesson-schema/`, `pipeline/`; README có lệnh chạy toàn bộ | Workspaces, hai thư mục mới, `npm run check` | unit: Vitest và pytest cho fixture đúng/sai; tay: chạy `npm run check` trên máy Windows |
| 2. CI báo lỗi trên PR khi lint, kiểu, unit test hoặc schema lỗi; không merge khi CI đỏ | `ci.yml` có đủ 4 kiểm tra và pytest; quy tắc ghi ở README, conventions, mẫu PR | tay: PR nháp tạm lần lượt làm hỏng từng kiểm tra, xác nhận đỏ, rồi đóng và xóa nhánh |
| 3. Mỗi PR có link preview; không có khóa bí mật trong repo | Vercel Git integration; không dùng token | tay: thấy link preview trên PR của story; quét secret repo |
| 4. `main` tự deploy production; quay về bản trước bằng một thao tác | Production branch `main`; Instant Rollback | tay, sau khi bạn merge: thấy deployment production; bấm Instant Rollback rồi promote lại |
| Kỳ vọng: push đến link preview dưới 5 phút | CI không build, có cache npm và `uv` | tay: đo thời gian trên PR của story |

## 8. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Không có branch protection nên vẫn merge được khi CI đỏ | Quy tắc viết rõ; CI cũng chạy trên `main` để phát hiện ngay nếu lỗi lọt qua; agent không tự merge |
| Vercel Hobby chỉ dành cho dự án phi thương mại | Dùng tạm khi còn cá nhân; cần xem lại gói trước khi thu phí |
| Vercel MCP có cùng quyền với tài khoản Vercel | Giữ bước duyệt thủ công cho thao tác ghi; chỉ gọi tool cần cho story |
| MCP thêm giữa chừng cần phiên mới | Trạng thái nằm trong `docs/work/E00-US01/`; `/run-story next` làm tiếp đúng pha |
| Workspaces làm đổi `package-lock.json`, build Vercel lỗi | Điều phối viên chạy `npm install`; kiểm tra build và preview trên PR thật |
| File trong `pipeline/.venv` lọt vào `tsc`/ESLint | Loại `pipeline/` khỏi `tsconfig.json` và ESLint |
| Sandbox Codex không có mạng nên không cài được gói | Điều phối viên cài `uv`, gói npm và gói Python trước pha 3 |
| Repo private có giới hạn phút GitHub Actions | CI không build, dùng cache; theo dõi mức dùng trong trang Billing |

## 9. Chia bước lớn

1. Viết cooking guide, liệt kê chính xác file, script và cấu trúc schema.
2. Cài `uv`, gói npm và gói Python.
3. Thiết lập workspaces, Vitest và script; loại `pipeline/` khỏi công cụ JS.
4. Viết `lesson-schema`, fixture, sinh kiểu, kiểm tra lệch.
5. Dựng `pipeline/` với lệnh `validate` và pytest.
6. Viết `ci.yml`; cập nhật README, tài liệu context, mẫu PR, `verify.mjs`.
7. Chạy `npm run check` và build.
8. Bạn kết nối Vercel MCP; Claude tạo project trong phiên mới.
9. Mở PR, xác nhận CI xanh và preview; chạy PR nháp thử CI đỏ rồi dọn dẹp.
10. Review. Sau khi bạn merge, kiểm tra production và rollback.

## 10. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (hoặc story không có UI)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi
- [x] Không còn câu hỏi mở
