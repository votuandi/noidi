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
| `npm run db:seed` | Nạp bài mẫu còn thiếu từ `db/seed/lessons` (không xóa schema) + đồng bộ media seed lên kho (local hoặc S3) |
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
- **Staging (E08-US01):** đã có preview tự động mỗi PR qua Vercel Git integration (xem mục dưới). **Production** và quy trình quay về bản trước là E08-US02 ở S6.

## Môi trường staging (Vercel Preview)

Staging chạy bằng **Vercel Git integration** (nối trực tiếp repo GitHub trong Vercel Dashboard — không lưu `VERCEL_TOKEN` hay secrets thật trong repo hoặc GitHub Secrets). Mỗi PR tạo một URL preview HTTPS riêng (`*.vercel.app`) và tự cập nhật khi push thêm commit.

### 1. Biến môi trường trên Vercel (scope **Preview**)

| Biến | Giá trị mẫu / nguồn | Ghi chú |
| --- | --- | --- |
| `DATABASE_URL` | `postgres://...` (Neon Postgres 17, branch staging) | Role owner; chỉ server, không dùng tiền tố `NEXT_PUBLIC_` |
| `STORAGE_DRIVER` | `s3` | Chuyển kho file sang driver S3-compatible |
| `S3_ENDPOINT` | `https://<account-id>.r2.cloudflarestorage.com` | Endpoint Cloudflare R2 (hoặc S3-compatible khác) |
| `S3_REGION` | `auto` | Mặc định `auto` với Cloudflare R2 |
| `S3_BUCKET` | `noidi-staging` | Bucket riêng cho staging, giữ **private** |
| `S3_ACCESS_KEY_ID` | `<r2-access-key-id>` | Bí mật, chỉ cấp quyền đọc/ghi bucket staging |
| `S3_SECRET_ACCESS_KEY` | `<r2-secret-access-key>` | Bí mật |
| `AUTH_SECRET` | Chuỗi ngẫu nhiên ≥ 32 ký tự | Khác với máy local và production |
| `SMTP_URL` | `smtps://resend:<api-key>@smtp.resend.com:465` | SMTP thật (ví dụ Resend) để gửi link/mã đăng nhập |
| `EMAIL_FROM` | `NóiĐi <no-reply@<domain>>` | Địa chỉ đã xác minh với nhà cung cấp SMTP |
| `AUTH_EMAIL_COOLDOWN_SECONDS` | `60` | Giãn cách gửi thư cho cùng email |
| `AUTH_EMAIL_IP_MAX_PER_HOUR` | `15` | Giới hạn gửi thư theo IP (lưu HMAC, không lưu IP thô) |

**Không đặt** các biến sau ở Preview:
- `APP_URL`: để trống để `resolveAppOrigin` tự nhận `VERCEL_BRANCH_URL` / `VERCEL_URL` khi `VERCEL_ENV=preview` (vẫn từ chối Origin giả mạo).
- `NOIDI_ADMIN_PIPELINE`: để trống để `/admin/lessons` ẩn mọi nút chạy pipeline local.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`: để trống vì mỗi PR có URL preview khác nhau; dùng đăng nhập email ở staging.

### 2. Khởi tạo DB và kho file staging

> **Cảnh báo:** không bao giờ chạy `db:reset`, `db:seed` hay lệnh ghi dữ liệu thử lên `DATABASE_URL` của **production**. Luôn kiểm tra kỹ chuỗi kết nối trước khi chạy.

Nếu nhà cung cấp Postgres (như Neon) không cấp quyền `CREATEROLE` cho user owner trong `DATABASE_URL`, tạo tay role `noidi_app` một lần trong bảng điều khiển SQL của nhà cung cấp trước khi chạy migration:

```sql
create role noidi_app nologin noinherit;
```

Sau đó chạy từ máy local với biến staging (không sửa `.env.local`):

```bash
DATABASE_URL="<staging-url>" npm run db:migrate
DATABASE_URL="<staging-url>" npm run db:test          # chỉ chạy nếu DB hỗ trợ extension pgtap
DATABASE_URL="<staging-url>" STORAGE_DRIVER=s3 S3_ENDPOINT="..." S3_REGION=auto S3_BUCKET="noidi-staging" S3_ACCESS_KEY_ID="..." S3_SECRET_ACCESS_KEY="..." npm run db:seed
# Hoặc chỉ đồng bộ lại media bài mẫu lên bucket S3:
STORAGE_DRIVER=s3 S3_ENDPOINT="..." S3_REGION=auto S3_BUCKET="noidi-staging" S3_ACCESS_KEY_ID="..." S3_SECRET_ACCESS_KEY="..." npm run db:seed:storage
# Cấp quyền admin sau khi tài khoản đã đăng nhập một lần trên staging:
DATABASE_URL="<staging-url>" npm run admin:grant -- you@example.com --note "Staging admin"
```

### 3. Tự kiểm trên iPhone thật qua HTTPS

Mở link preview HTTPS từ PR trên Safari iOS:
1. **Đăng nhập:** mở `/login`, nhập email thật, mở link hoặc nhập mã 6 số từ hộp thư → vào được `/library`.
2. **Nghe bài:** mở một bài học, phát audio và tua (kiểm tra stream `206 Partial Content` từ `/media/lessons/...` qua S3).
3. **Micro (Shadowing):** sang bước Shadowing, cấp quyền micro qua HTTPS và kiểm tra ghi âm hoạt động.
4. **Cổng admin:** mở `/admin/lessons` với tài khoản admin — xác nhận nút chạy pipeline bị ẩn và hiện thông báo chỉ chạy ở máy local.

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
