---
id: E08-US01
status: implemented
implementer: antigravity
updated: 2026-12-18
pr: https://github.com/votuandi/noidi/pull/31
---

# Cooking · E08-US01 · Môi trường staging: preview mỗi PR trên Vercel, Postgres và kho file staging

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Thêm driver kho object S3-compatible thuần Node (`src/lib/storage/s3.mjs` + `s3.d.ts`) và tích hợp vào `src/lib/storage/objects.ts` (`STORAGE_DRIVER=local|s3`, mặc định `local`).
- Nâng cấp `db/scripts/lib.mjs`, `seed-storage.mjs`, `lesson-publish.mjs`, `reset.mjs` dùng chung driver S3 khi `STORAGE_DRIVER=s3`; thêm `db/scripts/seed.mjs` (`npm run db:seed`); tăng `connectionTimeoutMillis` lên `10_000`.
- Mở rộng `resolveAppOrigin` (`src/lib/auth/origin.ts`) hỗ trợ `VERCEL_ENV=preview` (`VERCEL_BRANCH_URL` / `VERCEL_URL`).
- Thêm migration `request_ip_hash` trên `auth.email_tokens` + `src/lib/auth/ip.ts` + giới hạn gửi thư theo IP trong `src/lib/auth/store.ts` & `actions.ts` + cập nhật `src/lib/db/types.ts`.
- Cập nhật `.env.example`, `README.md`, `docs/context/architecture.md`, `.github/pull_request_template.md`, `docs/agents/templates/pr-body.md`.

**Không làm:**
- Không cài thêm gói npm mới.
- Không sửa migration cũ đã merge.
- Không thêm token Vercel hay secrets thật vào repo / `.github/workflows/`.
- Không thay đổi hành vi mặc định ở máy local (`STORAGE_DRIVER` trống vẫn là `local`, `NOIDI_ADMIN_PIPELINE` trống vẫn là `false`).

## 2. Chuẩn bị

| Loại | Tên | Phiên bản / giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| env | `STORAGE_DRIVER` | `local` | `local` (mặc định) hoặc `s3`; thêm vào `.env.example` |
| env | `S3_ENDPOINT` | `https://<account-id>.r2.cloudflarestorage.com` | Chỉ dùng khi `STORAGE_DRIVER=s3` |
| env | `S3_REGION` | `auto` | Mặc định `auto` (Cloudflare R2) |
| env | `S3_BUCKET` | `noidi-staging` | Bucket riêng cho staging, giữ private |
| env | `S3_ACCESS_KEY_ID` | `xxx` | Bí mật, chỉ server/script |
| env | `S3_SECRET_ACCESS_KEY` | `xxx` | Bí mật, chỉ server/script |
| env | `AUTH_EMAIL_IP_MAX_PER_HOUR` | `15` | Giới hạn gửi thư đăng nhập theo IP (mặc định 15/giờ) |

### Sự thật đã kiểm

- `db/scripts/db-types.mjs:32` đọc cả hai schema `public` và `auth`, nên thêm cột vào `auth.email_tokens` bắt buộc phải cập nhật `src/lib/db/types.ts` (đối chiếu bằng `db/scripts/db-types.mjs --check`).
- `src/app/api/{progress,vocab,vocab/lookup,listen-pass,test-attempt}/route.ts` đều gọi `resolveAppOrigin(new URL(request.url).origin)` để kiểm tra CSRF `request.headers.get("origin") !== expected`.
- `src/app/media/lessons/[...path]/route.ts` và `src/app/media/recordings/[...path]/route.ts` đều gọi `objectResponse(...)` từ `src/lib/storage/objects.ts`.
- Postgres local (`compose.yaml`, cổng `55432`) và Mailpit (`55025`/`55080`) đang chạy sẵn trên máy.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/lib/storage/s3.mjs` | tạo | Driver S3-compatible thuần Node (AWS SigV4 + `fetch`) | 1 |
| `src/lib/storage/s3.d.ts` | tạo | Khai báo kiểu TypeScript cho `s3.mjs` | 1 |
| `src/lib/storage/s3.test.ts` | tạo | Unit test cấu hình, chữ ký SigV4 và GET/PUT/DELETE S3 | 1 |
| `src/lib/storage/objects.ts` | sửa | Điều phối `STORAGE_DRIVER` (`local` \| `s3`) | 2 |
| `src/lib/storage/objects.test.ts` | sửa | Bổ sung test `storageDriver` và đọc/ghi/xóa qua S3 HTTP server | 2 |
| `src/lib/db/pool.ts` | sửa | Tăng `connectionTimeoutMillis` lên `10_000` | 3 |
| `db/scripts/lib.mjs` | sửa | Tăng timeout lên `10_000`; thêm `putStorageObject` hỗ trợ local/S3 | 3 |
| `db/scripts/seed-storage.mjs` | sửa | Chuyển `seedStorage` sang `async` và dùng `putStorageObject` | 3 |
| `db/scripts/lesson-publish.mjs` | sửa | Dùng `putStorageObject` thay cho `putLocalObject` | 3 |
| `db/scripts/reset.mjs` | sửa | `await seedStorage()` | 3 |
| `db/scripts/seed.mjs` | tạo | Áp `db/seed.sql` không xóa schema + chạy `seedStorage()` | 3 |
| `package.json` | sửa | Thêm script `"db:seed"` | 3 |
| `src/lib/auth/origin.ts` | sửa | Hỗ trợ `VERCEL_ENV=preview` (`VERCEL_BRANCH_URL`/`VERCEL_URL`) | 4 |
| `src/lib/auth/origin.test.ts` | sửa | Test các ca Vercel Preview, spoofed Origin, thiếu biến | 4 |
| `db/migrations/20261218120000_email_token_ip_limit.sql` | tạo | Thêm cột `request_ip_hash` và partial index trên `auth.email_tokens` | 5 |
| `src/lib/db/types.ts` | sửa | Bổ sung `request_ip_hash: string \| null;` cho `auth.email_tokens` | 5 |
| `src/lib/auth/ip.ts` | tạo | Hàm `extractClientIp` ưu tiên `x-real-ip`, dự phòng `x-forwarded-for` | 5 |
| `src/lib/auth/ip.test.ts` | tạo | Unit test `extractClientIp` | 5 |
| `src/lib/auth/store.ts` | sửa | Giới hạn gửi thư theo IP trong `issueEmailToken` | 5 |
| `src/lib/auth/actions.ts` | sửa | Truyền `extractClientIp(await headers())` vào `issueEmailToken` | 5 |
| `src/lib/auth/store.db.test.ts` | sửa | Thêm test tích hợp DB cho giới hạn theo IP và không lưu IP thô | 5 |
| `.env.example` | sửa | Thêm biến `STORAGE_DRIVER`, `S3_*`, `AUTH_EMAIL_IP_MAX_PER_HOUR` | 6 |
| `README.md` | sửa | Thêm mục `## Môi trường staging (Vercel Preview)` và lệnh `db:seed` | 6 |
| `docs/context/architecture.md` | sửa | Cập nhật kho file S3, giới hạn IP, `resolveAppOrigin`, staging | 6 |
| `.github/pull_request_template.md` | sửa | Thêm ô `- [ ] Đã xem link preview` | 6 |
| `docs/agents/templates/pr-body.md` | sửa | Thêm ô `- [ ] Đã xem link preview` | 6 |

## 4. Dữ liệu

```sql
-- db/migrations/20261218120000_email_token_ip_limit.sql
-- Lưu HMAC-SHA256 của IP client (không lưu IP thô) để giới hạn gửi thư đăng nhập theo IP.
alter table auth.email_tokens
  add column request_ip_hash text check (request_ip_hash ~ '^[0-9a-f]{64}$');

create index email_tokens_ip_idx
  on auth.email_tokens (request_ip_hash, created_at desc)
  where request_ip_hash is not null;
```

Kiểu TypeScript tương ứng trong `src/lib/db/types.ts` (`Database["auth"]["email_tokens"]`):

```ts
      created_at: string;
      request_ip_hash: string | null;
```

## 5. API / hợp đồng

Không thêm route HTTP mới. Hành vi các route hiện có giữ nguyên hợp đồng:
- `GET /media/lessons/[...path]` và `GET /media/recordings/[...path]`: trả `200`/`206`/`404`/`416` với `Accept-Ranges: bytes`, `Cache-Control`, `X-Content-Type-Options: nosniff` cho cả driver `local` và `s3`.
- Server Action `sendEmailLink`: trả `error: "rate-limited"` khi vượt giới hạn theo email **hoặc** theo IP.

## 6. UI spec

Không thêm màn hình hay component UI mới. Trang `/admin/lessons` đã ẩn nút chạy pipeline kèm `"Chỉ chạy được ở máy local."` khi `NOIDI_ADMIN_PIPELINE !== "1"`; trang `/login` đã hiển thị thông báo khi `error === "rate-limited"`. Pha 3b sẽ chụp kiểm tra `/login` và `/admin/lessons` ở 375 / 768 / 1280 px.

## 7. Các bước thực hiện

### Bước 1 — Driver S3-compatible thuần Node

- [x] Xong
- **File:** `src/lib/storage/s3.mjs` (tạo), `src/lib/storage/s3.d.ts` (tạo), `src/lib/storage/s3.test.ts` (tạo)
- **Tạo ra:**
  - `s3ConfigFromEnv(env?: Record<string, string | undefined>): S3Config`
  - `signS3Request(opts: { config: S3Config; method: "GET" | "PUT" | "DELETE"; key: string; headers?: Record<string, string>; payloadHash: string; now?: Date }): { url: string; headers: Record<string, string> }`
  - `s3PutObject(config: S3Config, key: string, data: Uint8Array, contentType: string, opts?: { overwrite?: boolean; fetchImpl?: typeof fetch }): Promise<void>`
  - `s3DeleteObject(config: S3Config, key: string, opts?: { fetchImpl?: typeof fetch }): Promise<void>`
  - `s3GetObjectResponse(config: S3Config, key: string, opts: { rangeHeader: string | null; cacheControl: string; contentType: string; fetchImpl?: typeof fetch }): Promise<Response>`
- **Làm gì:**
  - `s3ConfigFromEnv`: đọc `S3_ENDPOINT`, `S3_REGION` (mặc định `"auto"`), `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`. Thiếu bất kỳ biến bắt buộc nào hoặc `S3_ENDPOINT` không phải `http:`/`https:` → ném Error rõ tên biến thiếu (không bao giờ chèn giá trị secret vào thông báo lỗi). Bỏ dấu `/` cuối `endpoint`.
  - `signS3Request`: xây URL path-style `${endpoint}/${encodeURIComponent(bucket)}/${key.split("/").map(encodeURIComponent).join("/")}`. Ký AWS SigV4 (`AWS4-HMAC-SHA256`, service `s3`, `amzDate = YYYYMMDDTHHMMSSZ`, `dateStamp = YYYYMMDD`, `credentialScope = ${dateStamp}/${region}/s3/aws4_request`). Chuẩn hóa canonical headers (lowercase, trim, sort theo tên), luôn ký `host`, `x-amz-content-sha256`, `x-amz-date` và các header bổ sung (`content-type`, `if-none-match`, `range`). Trả `{ url, headers }` có `Authorization`, `x-amz-date`, `x-amz-content-sha256` và các header bổ sung (không truyền `host` vào `fetch` headers để tránh lỗi Node fetch).
  - `s3PutObject`: tính `sha256` hex của `data`; khi `overwrite !== true`, gửi thêm `if-none-match: *`. Nếu phản hồi `412` → ném Error có `code = "EEXIST"`. Phản hồi khác không phải 2xx → ném Error kèm status HTTP.
  - `s3DeleteObject`: dùng `EMPTY_SHA256`, coi `200`/`204`/`404` là đạt; trạng thái khác ném Error.
  - `s3GetObjectResponse`: dùng `EMPTY_SHA256`, nếu `rangeHeader` không rỗng thì gửi header `range`. Tạo `baseHeaders = { "Accept-Ranges": "bytes", "Cache-Control": cacheControl, "X-Content-Type-Options": "nosniff" }`. Nếu S3 trả `404` → trả `new Response(null, { status: 404, headers: baseHeaders })`. Nếu `416` → trả `416` kèm `Content-Range` (nếu có). Nếu `200` hoặc `206` → stream `res.body` với `Content-Type` (`res.headers.get("content-type") || contentType`), `Content-Length` (nếu có), `Content-Range` (khi `206` và có). Trạng thái khác → ném Error.
  - `s3.test.ts`: kiểm tra `s3ConfigFromEnv` (thiếu biến, endpoint sai scheme, mặc định `auto`, không lộ secret), `signS3Request` (định dạng `Authorization`, `SignedHeaders`, chữ ký ổn định với `now` cố định), và `s3PutObject`/`s3GetObjectResponse`/`s3DeleteObject` (200, 206, 404, 416, 412 → `EEXIST`, DELETE 204/404).
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/storage/s3.test.ts` → tất cả test đạt.
- **AC:** 2, 3

### Bước 2 — Tích hợp driver S3 vào `src/lib/storage/objects.ts`

- [x] Xong
- **File:** `src/lib/storage/objects.ts` (sửa), `src/lib/storage/objects.test.ts` (sửa)
- **Dùng:** `s3ConfigFromEnv`, `s3PutObject`, `s3DeleteObject`, `s3GetObjectResponse` từ `./s3.mjs` · **Tạo ra:** `export function storageDriver(value?: string): "local" | "s3"`
- **Làm gì:**
  - `storageDriver(value = process.env.STORAGE_DRIVER)`: `undefined` hoặc `""` hoặc `"local"` → `"local"`; `"s3"` → `"s3"`; mọi giá trị khác → ném Error (fail-closed).
  - Trong `putObject`, `deleteObject`, `objectResponse`: giữ nguyên kiểm tra `isValidObjectPath` và `MAX_OBJECT_BYTES` ở đầu hàm cho cả hai driver. Khi `storageDriver() === "s3"`, gọi hàm S3 tương ứng với key `${bucket}/${objectPath}` và `s3ConfigFromEnv()`. Giữ nguyên hành vi local và URL ký (`signObjectUrl`, `verifyObjectSignature`).
  - Trong `objects.test.ts`: thêm nhóm test cho `storageDriver` (mặc định `local`, `"s3"`, giá trị sai ném lỗi), `STORAGE_DRIVER=s3` thiếu `S3_*` ném lỗi, và chạy một server HTTP giả lập S3 bằng `node:http` trên `127.0.0.1:0` để kiểm `putObject` (kể cả `overwrite: false` → `EEXIST`), `objectResponse` (200, 206, 416, 404), `deleteObject`, và `signObjectUrl`/`verifyObjectSignature`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/storage/objects.test.ts src/lib/storage/recordings.test.ts` → tất cả test đạt.
- **AC:** 3

### Bước 3 — Script DB/Storage staging và timeout kết nối Postgres

- [x] Xong
- **File:** `src/lib/db/pool.ts` (sửa), `db/scripts/lib.mjs` (sửa), `db/scripts/seed-storage.mjs` (sửa), `db/scripts/lesson-publish.mjs` (sửa), `db/scripts/reset.mjs` (sửa), `db/scripts/seed.mjs` (tạo), `package.json` (sửa)
- **Dùng:** `s3ConfigFromEnv`, `s3PutObject` từ `../../src/lib/storage/s3.mjs` · **Tạo ra:** `putStorageObject(bucket, objectPath, data, contentType)` trong `db/scripts/lib.mjs`, lệnh `npm run db:seed`
- **Làm gì:**
  - `src/lib/db/pool.ts` (dòng 36) và `db/scripts/lib.mjs` (dòng 25): đổi `connectionTimeoutMillis` từ `5_000` thành `10_000`.
  - `db/scripts/lib.mjs`: thêm `export function storageDriver()` (như `objects.ts`, fail-closed) và `export async function putStorageObject(bucket, objectPath, data, contentType)`: kiểm tra đường dẫn hợp lệ, gọi `putLocalObject` khi `local` hoặc `s3PutObject(s3ConfigFromEnv(), `${bucket}/${objectPath}`, data, contentType, { overwrite: true })` khi `s3`.
  - `db/scripts/seed-storage.mjs`: đổi `seedStorage()` thành `async function seedStorage()`, dùng `await putStorageObject("lessons", objectPath, fs.readFileSync(localPath), contentType)`. Khi `local`, giữ kiểm tra file tồn tại; khi `s3`, in tên bucket (`S3_BUCKET`).
  - `db/scripts/reset.mjs`: `await seedStorage()`.
  - `db/scripts/lesson-publish.mjs`: đổi `putLocalObject("lessons", audio, bytes)` thành `await putStorageObject("lessons", audio, bytes, "audio/mp4")`.
  - `db/scripts/seed.mjs`: kết nối `DATABASE_URL`, chạy `db/seed.sql` (không xóa schema), in `ĐẠT  nạp db/seed.sql`, rồi `await seedStorage()`.
  - `package.json`: thêm `"db:seed": "node --env-file-if-exists=.env.local db/scripts/seed.mjs"` cạnh `db:seed:sql`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types lint` → đạt.
- **AC:** 3, 6

### Bước 4 — `resolveAppOrigin` cho Vercel Preview

- [x] Xong
- **File:** `src/lib/auth/origin.ts` (sửa), `src/lib/auth/origin.test.ts` (sửa)
- **Tạo ra:** `resolveAppOrigin(requestOrigin: string | null, env?: { APP_URL?: string; NODE_ENV?: string; VERCEL_ENV?: string; VERCEL_BRANCH_URL?: string; VERCEL_URL?: string }): string | null`
- **Làm gì:**
  - Ưu tiên `env.APP_URL` nếu có (giữ nguyên `parse(env.APP_URL)`).
  - Khi thiếu `APP_URL` và `env.VERCEL_ENV === "preview"`:
    - Chuẩn hóa `VERCEL_BRANCH_URL` và `VERCEL_URL` bằng `parseVercelOrigin(raw)`: chấp nhận host thuần (`foo.vercel.app`) hoặc URL `https://foo.vercel.app`; từ chối scheme khác `https:`, chuỗi có khoảng trắng/`@`/path/query/hash không hợp lệ.
    - Tập hợp các origin hợp lệ `[branchOrigin, deployOrigin]` (loại bỏ `null`). Nếu rỗng → trả `null` (fail-closed).
    - Nếu `parse(requestOrigin)` thuộc tập hợp hợp lệ → trả đúng `requestOrigin` đó; ngược lại trả phần tử đầu tiên (`branchOrigin ?? deployOrigin`).
  - Ngoài preview: giữ nguyên `env.NODE_ENV === "production" ? null : parse(requestOrigin)`.
  - `origin.test.ts`: thêm test cho `VERCEL_ENV=preview` (khớp `VERCEL_URL`, khớp `VERCEL_BRANCH_URL`, từ chối `https://evil.example` và trả `VERCEL_BRANCH_URL`, fallback sang `VERCEL_URL`, thiếu cả hai trả `null`, `APP_URL` thắng preview, `VERCEL_ENV=production` không dùng `VERCEL_URL`).
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/auth/origin.test.ts` → tất cả test đạt.
- **AC:** 5

### Bước 5 — Migration và giới hạn gửi thư theo IP

- [x] Xong
- **File:** `db/migrations/20261218120000_email_token_ip_limit.sql` (tạo), `src/lib/db/types.ts` (sửa), `src/lib/auth/ip.ts` (tạo), `src/lib/auth/ip.test.ts` (tạo), `src/lib/auth/store.ts` (sửa), `src/lib/auth/actions.ts` (sửa), `src/lib/auth/store.db.test.ts` (sửa)
- **Tạo ra:**
  - `extractClientIp(headerStore: Pick<Headers, "get">): string | null`
  - `DEFAULT_MAX_EMAILS_PER_IP_PER_HOUR = 15`, `maxEmailsPerIpPerHour(): number`
  - `issueEmailToken(db: Db, email: string, requestIp?: string | null)`
- **Làm gì:**
  - Tạo migration SQL đúng như mục 4; cập nhật `src/lib/db/types.ts` thêm `request_ip_hash: string | null;` ở `Database["auth"]["email_tokens"]`.
  - `src/lib/auth/ip.ts`: `extractClientIp` ưu tiên `x-real-ip`, nếu không có lấy phần tử đầu trước dấu `,` của `x-forwarded-for`. Trim, chỉ nhận chuỗi dài 1..128 ký tự khớp `/^[0-9A-Za-z:.,%-]+$/` (không khoảng trắng/ký tự điều khiển), sai thì trả `null`.
  - `src/lib/auth/store.ts`:
    - `maxEmailsPerIpPerHour()`: đọc `Number(process.env.AUTH_EMAIL_IP_MAX_PER_HOUR)`, trả số nguyên nếu `Number.isInteger(n) && n >= 1`, ngược lại trả `15` (fail-closed).
    - `ipHash(ip)`: `hmacHex("email-ip", ip)`.
    - `issueEmailToken(db, email, requestIp = null)`: nếu `requestIp` không rỗng, tính `hashedIp = ipHash(requestIp)`, khóa `pg_advisory_xact_lock(hashtextextended($1, 0))` với `auth-ip:${hashedIp}` **trước** `lockEmail(db, email)` để tránh deadlock. Đếm `auth.email_tokens` có `request_ip_hash = $1 and created_at > now() - interval '1 hour'`; nếu `>= maxEmailsPerIpPerHour()` → trả `{ kind: "rate-limited" }`. Khi `insert`, lưu `request_ip_hash` (`hashedIp ?? null`).
  - `src/lib/auth/actions.ts`: trong `sendEmailLink`, lấy `const clientIp = extractClientIp(await headers());` và gọi `issueEmailToken(db, email, clientIp)`.
  - `src/lib/auth/ip.test.ts`: test ưu tiên `x-real-ip`, tách `x-forwarded-for`, từ chối rỗng/quá dài/có khoảng trắng.
  - `src/lib/auth/store.db.test.ts`: thêm ca test giới hạn IP (đặt `AUTH_EMAIL_IP_MAX_PER_HOUR=2`, gửi 2 email khác nhau từ cùng IP đạt, email thứ 3 cùng IP bị `rate-limited`, IP khác vẫn đạt; `discardEmailToken` hoàn lại hạn mức; kiểm tra `request_ip_hash` trong DB là hex 64 ký tự và khác IP thô).
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/auth/ip.test.ts` → đạt (test DB chạy ở mục 9).
- **AC:** 5

### Bước 6 — Biến môi trường, tài liệu staging và mẫu PR

- [x] Xong
- **File:** `.env.example` (sửa), `README.md` (sửa), `docs/context/architecture.md` (sửa), `.github/pull_request_template.md` (sửa), `docs/agents/templates/pr-body.md` (sửa)
- **Làm gì:**
  - `.env.example`: bổ sung `STORAGE_DRIVER=local`, `S3_ENDPOINT`, `S3_REGION=auto`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `AUTH_EMAIL_IP_MAX_PER_HOUR=15` kèm ghi chú tiếng Việt ngắn gọn (rõ biến bí mật không đặt `NEXT_PUBLIC_`).
  - `README.md`: thêm lệnh `npm run db:seed` vào bảng lệnh; thêm mục `## Môi trường staging (Vercel Preview)` hướng dẫn đầy đủ: nối Vercel Git integration (không token Vercel trong repo/GitHub Secrets), bảng biến Preview (Neon Postgres 17, Cloudflare R2, Resend SMTP; không đặt `APP_URL`, `NOIDI_ADMIN_PIPELINE`, `GOOGLE_CLIENT_ID`/`SECRET`), tạo tay `noidi_app` khi thiếu `CREATEROLE`, lệnh `DATABASE_URL=<staging> npm run db:migrate`, `db:test`, `db:seed`, `db:seed:storage`, `admin:grant`, cảnh báo không chạy lệnh ghi lên production, và các bước tự kiểm trên iPhone thật qua HTTPS (đăng nhập, nghe bài, quyền micro ở Shadowing, `/admin/lessons` ẩn nút pipeline). Cập nhật câu "Chưa triển khai" ở mục CI thành phản ánh đã có staging E08-US01, còn production ở E08-US02.
  - `docs/context/architecture.md`: cập nhật hiện trạng staging, kho file S3-compatible (`STORAGE_DRIVER=s3`), `resolveAppOrigin` cho `VERCEL_ENV=preview`, giới hạn gửi thư theo IP (`request_ip_hash`), và các biến mới ở mục Bí mật và môi trường.
  - `.github/pull_request_template.md` và `docs/agents/templates/pr-body.md`: thêm `- [ ] Đã xem link preview` vào mục `### Trước khi merge`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test schema seed skills` → đạt.
- **AC:** 1, 2, 4, 6, 7, 8, 9

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC 2, 3 + Cổng chặn `STORAGE_DRIVER` | unit | `src/lib/storage/s3.test.ts`, `objects.test.ts` | `STORAGE_DRIVER` mặc định local, `"s3"` thiếu biến ném lỗi, giá trị lạ ném lỗi; không lộ secret trong lỗi |
| AC 3 + Ghi đè `recordings` trên S3 | unit | `src/lib/storage/s3.test.ts`, `objects.test.ts` | PUT 200, `overwrite: false` gửi `If-None-Match: *` và 412 → `EEXIST`; GET 200/206/416/404; DELETE 204/404; URL ký |
| AC 5 + Giả mạo `Origin` trên Preview | unit | `src/lib/auth/origin.test.ts` | `VERCEL_ENV=preview` khớp `VERCEL_BRANCH_URL`/`VERCEL_URL`, từ chối `evil.example`, thiếu cả hai trả `null`, `VERCEL_ENV=production` không tin `VERCEL_URL` |
| AC 5 + Tách IP client | unit | `src/lib/auth/ip.test.ts` | Ưu tiên `x-real-ip`, tách `x-forwarded-for`, loại chuỗi không hợp lệ |
| AC 5 + Spam nhiều email từ 1 IP + Không lưu IP thô | DB integration | `src/lib/auth/store.db.test.ts` | Vượt ngưỡng `AUTH_EMAIL_IP_MAX_PER_HOUR` chặn email mới từ cùng IP; IP khác vẫn qua; `discardEmailToken` hoàn hạn mức; cột lưu HMAC 64 hex |
| AC 4, 6 | pgTAP + DB check | `db/tests/`, `db/scripts/db-types.mjs` | `npm run db:reset && npm run db:check` (migration + pgTAP + types + `*.db.test.ts`) |
| AC 8 | unit + Playwright UI | `src/features/admin/pipeline/flag.test.ts` + Pha 3b | `pipelineEnabled()` trả `false` khi thiếu biến; kiểm tra `/login` và `/admin/lessons` ở 375/768/1280 px |
| AC 1, 7, 9 | rà soát + tay | `README.md`, mẫu PR | Không có `VERCEL_TOKEN` trong repo; mẫu PR có ô "Đã xem link preview"; thử iPhone thật sau khi nối Vercel |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

Ngoài sandbox (điều phối viên chạy với Postgres local đang bật):

```bash
npm run db:reset
node scripts/agents/verify.mjs db
```

## 10. Không được làm

- Không cài thêm thư viện npm/pip mới.
- Không sửa các file migration SQL đã merge trước đó.
- Không đọc hoặc sửa `.env`, `.env.local`, `.env.production`.
- Không lưu token dịch vụ ngoài vào repo hay `.github/workflows/`.
- Không commit/push trong Pha 3 (do điều phối viên làm ở Pha 4).

## 11. Câu hỏi còn mở

*(không có)*
