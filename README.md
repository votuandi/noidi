# NóiĐi

Ứng dụng web luyện nghe và shadowing tiếng Anh cho người Việt đi làm trong môi trường quốc tế. Hiện có landing page; ứng dụng học đang được xây theo kế hoạch trong `docs/plan/`.

## Chạy local

Cần Node 24 (`nvm install 24 && nvm use 24`, xem `.nvmrc`) và [uv](https://docs.astral.sh/uv/) cho pipeline Python (Windows: `winget install --id=astral-sh.uv -e`).

```bash
npm install
uv --directory pipeline sync   # tạo pipeline/.venv, tự tải Python 3.12
npm run dev                    # http://localhost:8050
```

### Cơ sở dữ liệu local (PostgreSQL)

Cần Docker đang chạy. Lần đầu build image Postgres + pgTAP mất vài phút. Chép `.env.example` thành `.env.local` và đặt `AUTH_SECRET` (≥ 32 ký tự ngẫu nhiên).

```bash
npm run db:start      # Postgres 17 (127.0.0.1:55432) + Mailpit (SMTP 55025, hộp thư http://127.0.0.1:55080)
npm run db:reset      # dựng lại DB từ migration + seed 2 bài mẫu, chép media vào .storage/
docker compose exec db psql -U noidi noidi   # xem dữ liệu (hoặc TablePlus/DBeaver với DATABASE_URL)
```

Chuyển dữ liệu từ Supabase local cũ (một lần, khi `supabase start` còn chạy): `npm run db:import-supabase -- --replace`. Lệnh chép mọi tài khoản, bảng và file, giữ nguyên id; người dùng đăng nhập lại một lần. Xem [ADR 0003](docs/adr/0003-postgres-tu-quan-ly.md).

### Đăng nhập và quyền admin (local)

Mở `http://localhost:8050/login`, nhập email để nhận link hoặc mã 6 số. Thư local nằm ở Mailpit: `http://127.0.0.1:55080`. Lần đăng nhập đầu tự tạo tài khoản và hồ sơ học.

Tài khoản phải đăng nhập một lần trước khi cấp quyền. Các lệnh đọc `DATABASE_URL` từ `.env.local` (mặc định Postgres local):

```bash
npm run admin:grant -- you@example.com
npm run admin:revoke -- you@example.com
# Có thể ghi chú khi cấp quyền:
npm run admin:grant -- you@example.com --note "Quản trị nội dung"
```

Để bật Google, tạo OAuth client loại **Web application** trong Google Cloud Console, đặt redirect URI là `http://localhost:8050/auth/callback` (tức `<APP_URL>/auth/callback`), rồi điền `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` trong `.env.local` và khởi động lại dev server.

Thử Safari iOS trên cùng mạng LAN: chạy `npx next dev -p 8050 -H 0.0.0.0`, mở `http://<IP-LAN>:8050/login` trên điện thoại, nhập email, đọc mã 6 số trong Mailpit trên laptop rồi gõ mã vào điện thoại. Link trong thư trỏ về `APP_URL` (`localhost`) nên không mở được trên điện thoại. Kiểm tra thêm đăng xuất và đăng nhập lại trên Safari desktop; thử Google sau khi cấu hình OAuth thật.

Chạy E2E Chromium bằng `npm run e2e` sau `npm run db:start`; cần `.env.local` có `DATABASE_URL`, `AUTH_SECRET`, `SMTP_URL`, `APP_URL`. Playwright tự mở dev server port 8050 hoặc dùng server đang chạy. E2E hiện chạy local, chưa đưa vào CI.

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
| `npm run db:start` · `npm run db:stop` | Bật/dừng Postgres + Mailpit (`compose.yaml`) |
| `npm run db:migrate` | Áp migration còn thiếu (`db/migrations/`) |
| `npm run db:reset` | Dựng lại DB local từ migration + seed (xóa dữ liệu local) |
| `npm run db:types` | Sinh `src/lib/db/types.ts` sau khi thêm migration |
| `npm run db:test` | Test RLS pgTAP (`db/tests/`) |
| `npm run db:check` | Migration + pgTAP + test tích hợp DB + kiểu DB khớp migration; cần DB đang chạy |
| `npm run admin:grant -- <email> [--note "ghi chú"]` | Cấp admin cho tài khoản đã đăng nhập |
| `npm run admin:revoke -- <email>` | Thu quyền admin |
| `npm run e2e` | Playwright Chromium; cần Postgres + Mailpit local |
| `uv --directory pipeline run noidi validate <lesson.json>` | Kiểm tra một bài theo schema |
| `npm run build` | Build production |

## Cấu trúc

| Thư mục | Nội dung |
| --- | --- |
| `src/` | App Next.js |
| `src/lib/db/` · `src/lib/auth/` · `src/lib/storage/` | Kết nối Postgres (`withUser`/`system`, kiểu sinh tự động), đăng nhập, kho file |
| `db/` | Migration SQL, test pgTAP, script DB, seed (2 bài mẫu + script TTS tạo lại audio), image Postgres |
| `compose.yaml` | Postgres + Mailpit cho máy local |
| `packages/lesson-schema/` | `lesson.schema.json` — hợp đồng dữ liệu bài học, nguồn chuẩn cho cả app và pipeline; kiểu TS sinh tự động |
| `pipeline/` | CLI Python sản xuất nội dung (`uv`, Typer) |

## CI

- **CI** (`.github/workflows/ci.yml`) chạy trên mỗi PR và mỗi lần push lên `main`: job `web` (lint, kiểu, unit test, schema, build), `pipeline` (pytest) và `db` (dựng Postgres, pgTAP, test tích hợp DB, kiểu DB, seed).
- **Không merge khi CI đỏ.** Repo private gói free không bật được branch protection, nên đây là quy tắc làm việc, không phải chặn tự động.
- Không có khóa bí mật nào trong repo; biến môi trường ghi tên ở `.env.example`, giá trị thật để trong `.env.local`.
- **Chưa triển khai:** giai đoạn này chỉ chạy local. Staging (preview mỗi PR trên Vercel + Postgres và kho file staging) là E08-US01 ở S3; production và quay về bản trước là E08-US02 ở S6.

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

Next.js 16.4 (App Router), React 19, TypeScript, Tailwind CSS v4, Motion, lucide-react. Vitest; JSON Schema (Ajv); pipeline Python 3.12 (uv, Typer, jsonschema, pytest); GitHub Actions. PostgreSQL 17 (`pg`), pgTAP, Playwright, nodemailer. Dự kiến: Vercel, kho object S3-compatible.
