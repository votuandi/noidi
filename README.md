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
| `npm run db:migrate:status` | Liệt kê migration đã áp/chờ áp, chỉ đọc |
| `npm run db:reset` | Dựng lại DB local từ migration + seed (xóa dữ liệu local) |
| `npm run db:seed` | Nạp bài mẫu còn thiếu từ `db/seed/lessons` (không xóa schema) + đồng bộ media seed lên kho (local hoặc S3) |
| `npm run db:types` | Sinh `src/lib/db/types.ts` sau khi thêm migration |
| `npm run db:test` | Test RLS pgTAP (`db/tests/`) |
| `npm run db:check` | Migration + pgTAP + test tích hợp DB + kiểu DB khớp migration; cần DB đang chạy |
| `npm run admin:grant -- <email> [--note "ghi chú"]` | Cấp admin cho tài khoản đã đăng nhập |
| `npm run admin:revoke -- <email>` | Thu quyền admin |
| `npm run ops:check-env` | Kiểm tra biến môi trường production (không nạp `.env.local`, không in giá trị) |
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
- **Staging (E08-US01):** đã có preview tự động mỗi PR qua Vercel Git integration (xem mục **Môi trường staging**).
- **Production (E08-US02):** `main` tự triển khai qua Vercel; CI không chạy migration production. Vận hành và quay về bản trước: xem mục [Môi trường production](#môi-trường-production).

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

## Môi trường production

Nhánh `main` tự triển khai production qua **Vercel Git integration**. Không lưu token Vercel hay khóa production trong repo hoặc GitHub Secrets. Thay `<domain-prod>` và `<prod-url>` trong các lệnh dưới bằng giá trị thật.

### 1. Kiến trúc tách biệt và biến môi trường Vercel (scope **Production**)

DB Postgres 17, bucket S3 (`noidi-prod`) và SMTP của production tách biệt hoàn toàn với staging: khác project/branch DB, khác bucket, khác khóa. Mỗi biến chỉ đặt ở scope **Production**, không tick chung với Preview.

| Biến | Giá trị mẫu / nguồn | Ghi chú |
| --- | --- | --- |
| `DATABASE_URL` | `postgres://...` (Neon Postgres 17, production) | Role owner, bí mật; kiểm tra tên host/DB khớp đúng project production trên Neon Console (`ops:check-env` chỉ chặn được tên chứa `staging`/`localhost`, không phát hiện được host Neon ngẫu nhiên `ep-...` của staging) |
| `STORAGE_DRIVER` | `s3` | Bắt buộc |
| `S3_ENDPOINT` | `https://<account-id>.r2.cloudflarestorage.com` | Phải là HTTPS |
| `S3_REGION` | `auto` | Mặc định `auto` với Cloudflare R2 |
| `S3_BUCKET` | `noidi-prod` | Bucket riêng, giữ **private** |
| `S3_ACCESS_KEY_ID` · `S3_SECRET_ACCESS_KEY` | Khóa R2 production | Bí mật, chỉ cấp quyền đọc/ghi bucket production |
| `APP_URL` | `https://<domain-prod>` | Bắt buộc; không dùng `*.vercel.app` |
| `AUTH_SECRET` | Chuỗi ngẫu nhiên ≥ 32 ký tự | Bí mật, khác local và staging |
| `CRON_SECRET` | Chuỗi ngẫu nhiên ≥ 16 ký tự | Bí mật; Vercel Cron tự gửi kèm khi gọi `/api/cron/*` |
| `SMTP_URL` | `smtps://resend:<api-key>@smtp.resend.com:465` | Bí mật, API key riêng cho production |
| `EMAIL_FROM` | `NóiĐi <no-reply@<domain-prod>>` | Tên miền đã xác minh SPF/DKIM/DMARC |
| `AUTH_EMAIL_COOLDOWN_SECONDS` | `60` | Giãn cách gửi thư cho cùng email |
| `AUTH_EMAIL_IP_MAX_PER_HOUR` | `15` | Giới hạn gửi thư theo IP |
| `GOOGLE_CLIENT_ID` · `GOOGLE_CLIENT_SECRET` | Google Cloud Console | Tùy chọn; redirect URI `https://<domain-prod>/auth/callback` |
| `NEXT_PUBLIC_POSTHOG_KEY` · `NEXT_PUBLIC_POSTHOG_HOST` | `phc_...` · `/ingest` | Nên có; công khai |
| `NEXT_PUBLIC_SENTRY_DSN` | DSN của project Sentry | Nên có; công khai |
| `SENTRY_ORG` · `SENTRY_PROJECT` · `SENTRY_AUTH_TOKEN` | Sentry | Chỉ dùng lúc build để đưa source map lên; token là bí mật |
| `AZURE_SPEECH_KEY` · `AZURE_SPEECH_REGION` | Azure Speech | Chấm phát âm; khóa là bí mật |
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY` | Nhà cung cấp LLM đang chọn | Chấm tóm tắt; bí mật, chỉ cần khóa của nhà cung cấp đang dùng |
| `VAPID_PUBLIC_KEY` · `VAPID_PRIVATE_KEY` · `VAPID_SUBJECT` | Cặp khóa VAPID | Nhắc học qua Web Push; khóa private là bí mật |

**Cấm đặt `1` trên production:** `NOIDI_ADMIN_PIPELINE`, `NOIDI_LLM_FAKE`, `NOIDI_TTS_FAKE`, `NOIDI_SPEECH_FAKE`, `NOIDI_ASR_FAKE`, `NOIDI_LOOKUP_FAKE`, `NOIDI_PUSH_FAKE`.

Trước khi triển khai, kiểm tra bộ biến. Lệnh chỉ đọc biến của tiến trình, **không** nạp `.env.local`, và chỉ in tên biến cùng lý do:

```bash
npm run ops:check-env
# Hoặc đọc từ file giữ ngoài repo (ví dụ xuất từ trình quản lý mật khẩu):
node --env-file="$HOME/noidi-prod.env" scripts/ops/prod-env-check.mjs
```

Sau khi triển khai, kiểm tra bản đang chạy:

```bash
curl -s https://<domain-prod>/api/health
# {"ok":true,"db":"ok","env":"production","release":"noidi@0.1.0+<sha>"}
```

DB lỗi thì route trả `503` với `"ok":false`; xem nguyên nhân trong log của Vercel và nhà cung cấp DB.

### 2. Sao lưu tự động DB và diễn tập khôi phục vào DB tạm

**Tự động:** bật **Neon PITR** (khôi phục về thời điểm bất kỳ) và đặt cửa sổ lưu 7 ngày trên gói Launch. Nên thêm lịch `pg_dump` hằng ngày, lưu ngoài nhà cung cấp DB. Dùng client PostgreSQL 17 và chuỗi kết nối trực tiếp (không qua pooler):

```bash
pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" -f "noidi-$(date +%F).dump"
```

File dump chứa dữ liệu cá nhân: lưu ở nơi mã hóa, giới hạn người truy cập, không để trong repo.

**Diễn tập khôi phục** (làm một lần trước beta, lặp lại định kỳ), chọn một cách:

- **Neon branch:** Neon Console → **Branches** → tạo branch mới từ một thời điểm trong quá khứ → lấy chuỗi kết nối của branch làm `TEMP_DATABASE_URL`.
- **File dump:** tạo DB Postgres 17 trống rồi chạy lệnh dưới. `--clean` xóa đối tượng đang có, nên **kiểm tra kỹ `TEMP_DATABASE_URL` không phải production**.

```bash
# Role không nằm trong file dump; bỏ qua lệnh này nếu DB tạm đã có role noidi_app.
psql "$TEMP_DATABASE_URL" -c "create role noidi_app nologin noinherit;"
pg_restore --clean --if-exists --no-owner --no-acl -d "$TEMP_DATABASE_URL" noidi-YYYY-MM-DD.dump
```

Xác minh, đối chiếu số dòng với production:

```bash
psql "$TEMP_DATABASE_URL" -c "select count(*) from meta.schema_migration;"
psql "$TEMP_DATABASE_URL" -c "select count(*) from public.lesson;"
psql "$TEMP_DATABASE_URL" -c "select rolname from pg_roles where rolname = 'noidi_app';"
```

Đạt thì ghi ngày diễn tập vào bảng dưới và xóa DB tạm (hoặc Neon branch).

> **Khi sự cố thật, ưu tiên PITR.** Dump dùng `--no-acl` nên không chứa GRANT cho `noidi_app`: DB khôi phục từ dump đủ để đối chiếu dữ liệu, nhưng app chưa chạy được cho tới khi cấp lại quyền theo các migration.

| Ngày | Cách khôi phục | Kết quả |
| --- | --- | --- |
| _chưa diễn tập_ | | |

### 3. Quy trình áp migration lên production

- **Ai chạy:** developer chạy tay từ máy local với `DATABASE_URL` production. **Không bao giờ** chạy tự động từ nhánh story hay GitHub Actions.
- **Thứ tự (expand-and-contract):** migration tương thích ngược (thêm bảng, cột nullable, index) áp **trước** khi merge PR vào `main`. Nhờ vậy code đang chạy không lỗi và Instant Rollback vẫn an toàn. Chỉ xóa cột/bảng cũ ở một PR sau, khi code đã ngừng đọc chúng.

Bốn bước, chạy từ nhánh có migration cần áp:

1. Thử trước trên staging:
   ```bash
   DATABASE_URL="<staging-url>" npm run db:migrate
   ```
2. Kiểm tra PITR còn điểm khôi phục gần nhất, hoặc chụp `pg_dump` như mục 2.
3. Xem migration đang chờ. Lệnh chỉ đọc; kiểm tra dòng `Mục tiêu:` đúng là production (nên nạp từ file giữ ngoài repo như `node --env-file="$HOME/noidi-prod.env" db/scripts/migrate.mjs --status` để tránh lưu mật khẩu vào lịch sử shell):
   ```bash
   DATABASE_URL="<prod-url>" npm run db:migrate:status
   ```
4. Áp rồi xác minh lại:
   ```bash
   DATABASE_URL="<prod-url>" npm run db:migrate
   DATABASE_URL="<prod-url>" npm run db:migrate:status   # Chờ áp: 0
   curl -s https://<domain-prod>/api/health              # "ok":true
   ```

Lần đầu trên DB trống, nếu nhà cung cấp không cấp `CREATEROLE`, tạo role `noidi_app` trước như ở mục staging.

### 4. Quay về bản trước (Instant Rollback < 1 phút)

1. Ghi lại release hiện tại:
   ```bash
   curl -s https://<domain-prod>/api/health
   ```
2. Vercel Dashboard → Project → **Deployments** → chọn bản Production ổn định ngay trước đó → `...` → **Instant Rollback** → xác nhận. Có hiệu lực dưới 1 phút, không build lại.
3. Chạy lại lệnh ở bước 1: `release` phải quay về SHA cũ và `ok` là `true`.

**DB:** nhờ expand-and-contract nên không cần rollback DB.

**Đưa bản sửa lên:** sửa ở nhánh mới → mở PR → CI xanh → merge `main`. Sau Instant Rollback, Vercel **ngừng tự gán tên miền production** cho bản mới, nên khi bản sửa build xong hãy vào **Deployments** → chọn bản đó → **Promote to Production** (hoặc **Undo Rollback**). Kiểm tra `release` mới bằng `/api/health`; các lần merge sau lại tự triển khai.

| Ngày thử | Release trước → sau | Thời gian |
| --- | --- | --- |
| _chưa thử_ | | |

### 5. Đưa gói bài từ máy local lên production và xuất bản

1. Sinh và duyệt bài bằng pipeline ở máy local như bình thường.
2. Đẩy gói bài dạng nháp lên production bằng một lệnh (không sửa `.env.local`):
   ```bash
   DATABASE_URL="<prod-url>" STORAGE_DRIVER=s3 S3_ENDPOINT="..." S3_REGION=auto S3_BUCKET="noidi-prod" S3_ACCESS_KEY_ID="..." S3_SECRET_ACCESS_KEY="..." npm run lesson -- publish <slug> --draft
   ```
3. Tài khoản admin phải đăng nhập production một lần, rồi được cấp quyền:
   ```bash
   DATABASE_URL="<prod-url>" npm run admin:grant -- <email>
   ```
4. Mở `https://<domain-prod>/admin/lessons`, xem trước bản nháp rồi bấm **Xuất bản**. Người học chỉ thấy bài sau bước này.

### 6. Đánh giá gói dịch vụ cho giai đoạn beta

| Dịch vụ | Gói đề xuất | Lý do |
| --- | --- | --- |
| Vercel | **Pro** | Hobby chỉ cho dự án phi thương mại và chỉ hỗ trợ cron tối đa 1 lần/ngày, trong khi `vercel.json` chạy `/api/cron/send-reminders` mỗi 5 phút (`*/5 * * * *`) |
| Neon Postgres 17 | **Launch** | PITR 7 ngày; tách project/branch khỏi staging |
| Cloudflare R2 | **Trả theo dùng** (có hạn mức miễn phí) | Miễn phí egress, hợp với phát audio/video |
| Resend SMTP | **Free**, nâng **Pro** khi vượt | Free có 3.000 thư/tháng, đủ cho beta đầu; theo dõi thêm hạn mức gửi theo ngày |

Giá và hạn mức có thể đổi: xem lại trang giá của từng nhà cung cấp trước khi đăng ký.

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
