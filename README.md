# NóiĐi

Ứng dụng web luyện nghe và shadowing tiếng Anh cho người Việt đi làm trong môi trường quốc tế. Hiện có landing page; ứng dụng học đang được xây theo kế hoạch trong `docs/plan/`.

## Chạy local

Cần Node 24 (`nvm install 24 && nvm use 24`, xem `.nvmrc`) và [uv](https://docs.astral.sh/uv/) cho pipeline Python (Windows: `winget install --id=astral-sh.uv -e`).

```bash
npm install
uv --directory pipeline sync   # tạo pipeline/.venv, tự tải Python 3.12
npm run dev                    # http://localhost:8050
```

### Cơ sở dữ liệu local (Supabase)

Cần Docker Desktop đang chạy. Lần đầu tải image mất vài phút.

```bash
npm run db:start      # Supabase local: API http://127.0.0.1:54321, Studio http://127.0.0.1:54323
npm run db:reset      # dựng lại DB từ migration + seed 2 bài mẫu (audio, transcript, bài test)
npx supabase status   # lấy URL và khóa để điền .env.local
```

### Đăng nhập và quyền admin (local)

Mở `http://localhost:8050/login`, nhập email để nhận link hoặc mã 6 số. Thư local nằm ở Mailpit: `http://127.0.0.1:54324`. Lần đăng nhập đầu tự tạo tài khoản và hồ sơ học.

Tài khoản phải đăng nhập một lần trước khi cấp quyền. Các lệnh đọc `NEXT_PUBLIC_SUPABASE_URL` và `SUPABASE_SECRET_KEY` từ `.env.local`:

```bash
npm run admin:grant -- you@example.com
npm run admin:revoke -- you@example.com
# Có thể ghi chú khi cấp quyền:
npm run admin:grant -- you@example.com --note "Quản trị nội dung"
```

Để bật Google, tạo OAuth client loại **Web application** trong Google Cloud Console, đặt redirect URI là `http://127.0.0.1:54321/auth/v1/callback`. Chép `supabase/.env.example` thành `supabase/.env`, điền client ID/secret rồi khởi động lại Supabase bằng `npm run db:stop && npm run db:start`. File `supabase/.env` chỉ nằm ở máy local.

Thử Safari iOS trên cùng mạng LAN: chạy `npx next dev -p 8050 -H 0.0.0.0`, mở `http://<IP-LAN>:8050/login` trên điện thoại, nhập email, đọc mã 6 số trong Mailpit trên laptop rồi gõ mã vào điện thoại. Link trong thư trỏ về `localhost` nên không mở được trên điện thoại. Kiểm tra thêm đăng xuất và đăng nhập lại trên Safari desktop; thử Google sau khi cấu hình OAuth thật.

Chạy E2E Chromium bằng `npm run e2e` sau `npm run db:start`; cần `.env.local` có đủ URL, publishable key và secret key. Playwright tự mở dev server port 8050 hoặc dùng server đang chạy. E2E hiện chạy local, chưa đưa vào CI.

Kiểm tra toàn bộ trước khi mở PR — lint, kiểu, unit test, schema bài học, seed, pytest:

```bash
npm run check
```

| Lệnh | Việc |
| --- | --- |
| `npm run lint` · `npm run typecheck` · `npm test` | Từng bước kiểm tra của app |
| `npm run schema:check` | Schema hợp lệ, kiểu TS khớp schema, fixture đúng/sai |
| `npm run schema:generate` | Sinh lại `packages/lesson-schema/src/lesson.generated.ts` sau khi sửa schema |
| `npm run pipeline:test` | Pytest của pipeline |
| `npm run db:reset` | Dựng lại DB local từ migration + seed |
| `npm run db:types` | Sinh `src/lib/supabase/database.types.ts` sau khi thêm migration |
| `npm run db:check` | pgTAP + kiểu DB khớp migration; cần DB đang chạy |
| `npm run db:stop` | Dừng Supabase local |
| `npm run admin:grant -- <email> [--note "ghi chú"]` | Cấp admin cho tài khoản đã đăng nhập |
| `npm run admin:revoke -- <email>` | Thu quyền admin |
| `npm run e2e` | Playwright Chromium cho auth; cần Supabase local |
| `uv --directory pipeline run noidi validate <lesson.json>` | Kiểm tra một bài theo schema |
| `npm run build` | Build production |

## Cấu trúc

| Thư mục | Nội dung |
| --- | --- |
| `src/` | App Next.js |
| `src/lib/supabase/` | Client và kiểu DB |
| `supabase/` | Config, migration SQL, test pgTAP, seed (2 bài mẫu + script TTS tạo lại audio) |
| `packages/lesson-schema/` | `lesson.schema.json` — hợp đồng dữ liệu bài học, nguồn chuẩn cho cả app và pipeline; kiểu TS sinh tự động |
| `pipeline/` | CLI Python sản xuất nội dung (`uv`, Typer) |

## CI

- **CI** (`.github/workflows/ci.yml`) chạy trên mỗi PR và mỗi lần push lên `main`: job `web` (lint, kiểu, unit test, schema, build), `pipeline` (pytest) và `db` (pgTAP, kiểu DB, seed).
- **Không merge khi CI đỏ.** Repo private gói free không bật được branch protection, nên đây là quy tắc làm việc, không phải chặn tự động.
- Không có khóa bí mật nào trong repo; biến môi trường ghi tên ở `.env.example`, giá trị thật để trong `.env.local`.
- **Chưa triển khai:** giai đoạn này chỉ chạy local. Staging (preview mỗi PR trên Vercel + Supabase staging) là E08-US01 ở S3; production và quay về bản trước là E08-US02 ở S6.

## Tài liệu

| Thư mục | Nội dung |
| --- | --- |
| [`docs/plan/`](docs/plan/README.md) | Kế hoạch sản phẩm, nội dung, phần mềm; 9 epic và 46 user story (Admin CMS trước, admin và người học đi cặp) |
| [`docs/context/`](docs/context/) | Kiến trúc, quy ước, design system — bản ngắn cho người và agent |
| [`docs/agents/`](docs/agents/README.md) | Playbook `/run-story` cho Claude Code và Codex |
| `docs/work/<ID>/` | Hồ sơ plan, cooking, review của từng story |

## Làm một story với agent

```
/run-story e01-us02      # trong Claude Code
$run-story e01-us02      # trong Codex
/run-story next          # tự chọn: story đang dở, hoặc story sẵn sàng tiếp theo
```

Cài đặt một lần: [`docs/agents/setup.md`](docs/agents/setup.md).

## Công nghệ

Next.js 16.4 (App Router), React 19, TypeScript, Tailwind CSS v4, Motion, lucide-react. Vitest; JSON Schema (Ajv); pipeline Python 3.12 (uv, Typer, jsonschema, pytest); GitHub Actions. Dự kiến: Supabase, Playwright, Vercel.
