---
id: E07-US04
status: implemented
implementer: worker
updated: 2026-12-26
pr: https://github.com/votuandi/noidi/pull/49
---

# Cooking · E07-US04 · Quyền riêng tư bản ghi và xóa dữ liệu

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` vào `docs/work/E07-US04/implement-report.md`. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Migration DB: `profile.recording_consent_at`, bảng `recording_cleanup_run` (RLS chỉ admin SELECT), pgTAP test `22_recording_privacy_cleanup.test.sql`.
- Storage: `readObjectBytes` và `listObjects` cho cả `local` và `s3` (S3 ListObjectsV2).
- Core privacy: ZIP builder thuần Node (`src/lib/privacy/zip.ts`), các hàm `src/lib/privacy/retention.ts`, `src/lib/privacy/cleanup.ts`, `src/lib/privacy/export.ts`, `src/lib/privacy/account.ts`.
- API & Cron: `POST /api/settings/recording-retention`, `POST /api/account/recordings/delete`, `GET /api/account/export`, `POST /api/account/delete`, `GET /api/cron/cleanup-recordings`, `vercel.json`, `.env.example` (`CRON_SECRET`).
- UI người học: hộp chọn thời hạn lần đầu ghi âm trong `ShadowingStep`; thẻ **Dữ liệu & quyền riêng tư** (`DataPrivacyCard`) tại `/settings`; trang chính sách riêng tư `/privacy` + link từ Footer, `/settings`, và hộp chọn lần đầu ghi âm.
- UI admin: thẻ **Job xóa bản ghi** trên `/admin/dashboard`.

**Không làm:**
- Không thêm thư viện npm mới.
- Không thêm chức năng admin nghe/tải bản ghi người học.
- Không thay đổi luồng `POST /api/speech-assess` (đã tôn trọng `recording_retention_days = 0`).

## 2. Chuẩn bị (điều phối viên làm trước)

| Loại | Tên | Phiên bản / giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| env | `CRON_SECRET` | `thay-bang-chuoi-ngau-nhien-it-nhat-32-ky-tu` | Thêm vào `.env.example`, chỉ server đọc, ≥ 16 ký tự |

Không cần cài gói npm mới.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261226130000_recording_privacy_cleanup.sql` | tạo | `profile.recording_consent_at` + bảng `recording_cleanup_run` + RLS | 1 |
| `db/tests/22_recording_privacy_cleanup.test.sql` | tạo | pgTAP test cột mới, RLS `recording_cleanup_run`, cascade xóa `auth.users` | 1 |
| `src/lib/storage/s3.mjs` & `src/lib/storage/s3.d.ts` & `src/lib/storage/s3.test.ts` | sửa | Thêm `s3GetObjectBytes`, `s3ListObjects` (ListObjectsV2) + unit test | 2 |
| `src/lib/storage/objects.ts` & `src/lib/storage/objects.test.ts` | sửa | Thêm `readObjectBytes`, `listObjects` cho `local` và `s3` + unit test | 2 |
| `src/lib/privacy/zip.ts` & `src/lib/privacy/zip.test.ts` | tạo | Tạo file `.zip` chuẩn STORE + CRC32 thuần Node + unit test | 3 |
| `src/lib/privacy/retention.ts` & `src/lib/privacy/cleanup.ts` & `src/lib/privacy/cleanup.test.ts` | tạo | Validate thời hạn 0/7/30/90, logic job xóa bản ghi quá hạn qua `system()` | 3 |
| `src/lib/privacy/export.ts` & `src/lib/privacy/account.ts` | tạo | Gom dữ liệu + audio ra ZIP; xóa mọi bản ghi `recordings/<user_id>/`; xóa tài khoản (`auth.users` + storage) | 3 |
| `src/app/api/settings/recording-retention/route.ts` & `route.test.ts` | tạo | Đổi thời hạn lưu bản ghi + ghi nhận `recording_consent_at` | 4 |
| `src/app/api/account/recordings/delete/route.ts` & `route.test.ts` | tạo | Xóa toàn bộ bản ghi audio của người học (giữ điểm số) | 4 |
| `src/app/api/account/export/route.ts` & `route.test.ts` | tạo | Tải về file `.zip` chứa `data.json` + `recordings/*.wav` | 4 |
| `src/app/api/account/delete/route.ts` & `route.test.ts` | tạo | Xóa vĩnh viễn tài khoản + file storage + xóa cookie phiên | 4 |
| `src/app/api/cron/cleanup-recordings/route.ts` & `route.test.ts` | tạo | Vercel Cron xóa bản ghi quá hạn, bảo vệ bằng `CRON_SECRET` fail-closed | 5 |
| `vercel.json` & `.env.example` | tạo/sửa | Cấu hình lịch cron `0 19 * * *` và biến `CRON_SECRET` | 5 |
| `src/content/privacy.ts` | tạo | Toàn bộ chuỗi tiếng Việt cho `/privacy`, `/settings` Dữ liệu, và hộp chọn lần đầu ghi âm | 6 |
| `src/app/privacy/page.tsx` & `src/components/footer.tsx` | tạo/sửa | Trang chính sách riêng tư `/privacy` + link ở Footer | 6 |
| `src/app/(app)/settings/data-privacy-card.tsx` & `src/app/(app)/settings/page.tsx` | tạo/sửa | Mục **Dữ liệu & quyền riêng tư** tại `/settings` | 7 |
| `src/features/shadowing/components/recording-consent-card.tsx`, `shadowing-step.tsx`, `lesson-flow.tsx`, `player/data.ts`, `learn/page.tsx` | tạo/sửa | Hộp chọn thời hạn lần đầu ghi âm + nối `recordingRetentionDays` / `needsRecordingConsent` | 7 |
| `src/features/admin/data.ts`, `src/content/admin.ts`, `src/app/admin/dashboard/page.tsx` | sửa | Đọc `recording_cleanup_run` mới nhất và hiển thị ô **Job xóa bản ghi** trên `/admin/dashboard` | 8 |

## 4. Dữ liệu

```sql
-- db/migrations/20261226130000_recording_privacy_cleanup.sql

alter table public.profile
  add column recording_consent_at timestamptz;

comment on column public.profile.recording_consent_at is
  'Thời điểm người học xác nhận lựa chọn lưu bản ghi giọng nói lần đầu; null = chưa chọn.';

create table public.recording_cleanup_run (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null check (status in ('running', 'ok', 'error')),
  deleted_files integer not null default 0 check (deleted_files >= 0),
  cleared_rows integer not null default 0 check (cleared_rows >= 0),
  error_message text
);

create index recording_cleanup_run_started_idx
  on public.recording_cleanup_run (started_at desc);

comment on table public.recording_cleanup_run is
  'Nhật ký tổng hợp từng lần chạy job xóa bản ghi quá hạn (không lưu user_id hay đường dẫn file).';

alter table public.recording_cleanup_run enable row level security;

create policy recording_cleanup_run_admin_select
  on public.recording_cleanup_run
  for select
  to noidi_app
  using (public.is_admin());

grant select on public.recording_cleanup_run to noidi_app;
```

Sau migration, điều phối viên chạy `npm run db:reset && npm run db:types && npm run db:test` (cần Docker ngoài sandbox).

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/settings/recording-retention` | `POST` | Người học (Origin + session) | `{ retentionDays: 0 \| 7 \| 30 \| 90 }` | `200 { ok: true, retentionDays, consentAt }` | `400` giá trị sai, `401` chưa đăng nhập, `403` sai Origin, `413` body > 1KB, `500` lỗi DB |
| `/api/account/recordings/delete` | `POST` | Người học (Origin + session) | `{}` | `200 { ok: true, deletedFiles, clearedRows }` | `401`, `403`, `500` |
| `/api/account/export` | `GET` | Người học (session) | — | `200 application/zip` (`Cache-Control: private, no-store`, `Content-Disposition: attachment; filename="noidi-data-YYYY-MM-DD.zip"`) | `401`, `500` |
| `/api/account/delete` | `POST` | Người học (Origin + session) | `{ confirm: string }` (chuẩn hóa bỏ dấu/hoa thường phải bằng `"xoa tai khoan"`) | `200 { ok: true }` + xóa cookie `noidi_session` | `400` sai chuỗi xác nhận, `401`, `403`, `413`, `500` |
| `/api/cron/cleanup-recordings` | `GET` | Vercel Cron (`Authorization: Bearer <CRON_SECRET>`) | — | `200 { ok: boolean, runId, deletedFiles, clearedRows, errors }` | `503` thiếu `CRON_SECRET` (< 16 ký tự), `401` sai/thiếu token, `500` |

Mọi response từ các route trên đặt `Cache-Control: private, no-store` (hoặc `no-store`).

## 6. UI spec

### 6.1 Trang chính sách riêng tư — `/privacy`

Wireframe (375 px):
```
┌──────────────────────────┐
│ [Logo NóiĐi]   [Đăng nhập]│
│ ◄ Quay lại               │
│ Chính sách riêng tư      │
│ Cập nhật: 26/12/2026     │
│ ┌──────────────────────┐ │
│ │ 1. Dữ liệu thu thập  │ │
│ │ 2. Bản ghi giọng nói │ │
│ │ 3. Nhà cung cấp...   │ │
│ │ 4. Quyền người học   │ │
│ │    (NĐ 13/2023)      │ │
│ └──────────────────────┘ │
│ [Quản lý dữ liệu →]      │
└──────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Container | `shell`, nội dung `max-w-3xl` |
| Khoảng cách | Các section cách nhau `gap-6` (24 px); padding thẻ `p-6 sm:p-8` |
| Màu | Nền trang `bg-white`, thẻ chính `bg-mist`, thẻ cảnh báo/điểm nhấn `bg-white border border-ink/10`, chữ `text-ink` và `text-ink-soft`, link `text-azure hover:text-azure-deep` |
| Kiểu chữ | H1 `font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] text-ink`; H2 `font-display text-2xl font-bold text-ink`; nội dung `text-base leading-relaxed text-ink` |
| Bo góc | Thẻ `rounded-3xl`, nút `ButtonLink` `rounded-full` |
| Component dùng lại | `Logo`, `ButtonLink`, `Footer` |
| Responsive | 375: 1 cột, nút rộng 100%; 768/1280: `max-w-3xl`, nút `sm:w-auto` |
| A11y | `<main>`, tiêu đề phân cấp H1→H2, vùng chạm link/nút ≥ 44 px (`min-h-11`), `lang="vi"` |
| Chữ trên giao diện | Xem `src/content/privacy.ts`: tiêu đề "Chính sách riêng tư", nêu rõ Azure Speech Services (chấm phát âm, không gửi email/PII), LLM (Anthropic/OpenAI/Gemini chấm tóm tắt, không gửi PII, OpenAI `store: false`), PostHog EU & Sentry (ẩn danh), và quyền theo Nghị định 13/2023/NĐ-CP |

### 6.2 Mục Dữ liệu & quyền riêng tư — `/settings`

Wireframe (375 px):
```
┌──────────────────────────┐
│ Dữ liệu & quyền riêng tư │
│ Thời hạn lưu bản ghi     │
│ (●) 30 ngày (mặc định)   │
│ ( ) 7 ngày               │
│ ( ) 90 ngày              │
│ ( ) Không lưu            │
│ [Lưu thời hạn]           │
│ ──────────────────────── │
│ Bản ghi hiện có: N file  │
│ [Xóa toàn bộ bản ghi]    │
│ ──────────────────────── │
│ Tải về dữ liệu của bạn   │
│ [Tải dữ liệu (.zip)]     │
│ ──────────────────────── │
│ Vùng nguy hiểm           │
│ [Xóa tài khoản]          │
│ (Mở ô nhập XÓA TÀI KHOẢN)│
└──────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Container | Cùng chiều rộng `max-w-xl` như thẻ Tài khoản và `ShadowSettingsCard` trên `/settings` |
| Khoảng cách | Thẻ cách trên `mt-6`, nội dung `gap-6`, padding `p-6 sm:p-8` |
| Màu | Thẻ chính `bg-mist rounded-3xl`; khối Vùng nguy hiểm `rounded-2xl border border-bad/30 bg-white p-5`; radio chọn `border-azure bg-white`; chữ `text-ink` / `text-ink-soft`; phản hồi thành công `text-good`, lỗi `text-bad` |
| Component dùng lại | `Button` (`tone="blue"`, `tone="outlineInk"`, `tone="ink"`), `StateNotice` |
| Trạng thái | Lưu/xóa đang chạy: `disabled`, đổi chữ nút ("Đang lưu…", "Đang xóa…", "Đang chuẩn bị…"); thành công/lỗi: `role="status"` / `role="alert"` kèm icon; khi chưa có bản ghi: nút Xóa toàn bộ bản ghi `disabled` với ghi chú "Hiện chưa có bản ghi nào được lưu." |
| Chuyển động | `transition-colors` / `active:scale-[0.98] motion-reduce:transform-none` |
| A11y | `<fieldset>` + `<legend>` cho 4 lựa chọn thời hạn, mỗi label `min-h-11`, xác nhận 2 bước cho Xóa toàn bộ bản ghi và Xóa tài khoản |

### 6.3 Hộp chọn lần đầu ghi âm — `ShadowingStep` (`/lesson/[slug]/learn`)

- Khi `mode === "learner"` và `needsRecordingConsent === true`: ngay đầu `ShadowingStep` (hoặc khi người học chưa xác nhận), hiện thẻ `RecordingConsentCard` (`rounded-2xl border border-azure/25 bg-white p-5`) với tiêu đề **"Lưu bản ghi để so sánh tiến bộ"**, 4 lựa chọn radio (`30 ngày (mặc định)`, `7 ngày`, `90 ngày`, `Không lưu — chỉ giữ điểm số`), link **"Đọc chính sách riêng tư"** (`/privacy`), và nút **"Xác nhận lựa chọn"** (`Button` tone `blue`).
- Khi chưa xác nhận, các nút bắt đầu ghi âm vẫn có thể hiển thị hộp nhắc hoặc sau khi xác nhận thành công (`POST /api/settings/recording-retention`), thẻ ẩn đi và hiện thông báo nhỏ "Đã lưu lựa chọn quyền riêng tư bản ghi." (có thể đổi lại bất cứ lúc nào ở `/settings`).

### 6.4 Ô Job xóa bản ghi — `/admin/dashboard`

- Thêm section **"Quyền riêng tư & dọn bản ghi"** trên `/admin/dashboard` với lưới 3 ô (`grid gap-4 sm:grid-cols-3`, nền `bg-mist rounded-2xl p-5`) giống `SpeechScoringStats`:
  1. **Lần chạy gần nhất**: ngày giờ theo `Asia/Ho_Chi_Minh` (hoặc `Chưa chạy` nếu chưa có dòng nào).
  2. **Số file đã xóa**: số nguyên `tabular-nums` (hoặc `0`).
  3. **Trạng thái**: biểu tượng + nhãn (`Thành công` `text-good` / `Có lỗi` `text-bad` / `Đang chạy` `text-warn` / `Chưa chạy` `text-ink-soft`), kèm `error_message` rút gọn nếu có lỗi.

## 7. Các bước thực hiện

### Bước 1 — Migration DB và pgTAP test

- [x] Xong
- **File:** `db/migrations/20261226130000_recording_privacy_cleanup.sql` (tạo), `db/tests/22_recording_privacy_cleanup.test.sql` (tạo)
- **Làm gì:** Tạo migration đúng mục 4. Viết pgTAP test kiểm tra:
  1. `profile.recording_consent_at` tồn tại, mặc định `null`, người học cập nhật được dòng của mình, không cập nhật được của người khác.
  2. `recording_cleanup_run` bật RLS; người học thường (`noidi_app`, không phải admin) SELECT thấy 0 dòng và bị chặn INSERT/UPDATE/DELETE; admin SELECT thấy dòng đã chèn (chèn bằng owner/postgres) nhưng vẫn bị chặn INSERT/UPDATE/DELETE.
  3. Xóa dòng trong `auth.users` tự động cascade xóa sạch `profile`, `speech_attempt`, `vocab_item`, `lesson_progress`, `auth.sessions`.
- **Kiểm tra xong bước:** Điều phối viên chạy `npm run db:reset && npm run db:types && npm run db:test` (nếu trong sandbox không có Docker → ghi "chưa xác minh được" trong báo cáo).
- **AC:** AC 1, AC 2, AC 3

### Bước 2 — Mở rộng Storage (`readObjectBytes`, `listObjects`)

- [x] Xong
- **File:** `src/lib/storage/s3.mjs` (sửa), `src/lib/storage/s3.d.ts` (sửa), `src/lib/storage/s3.test.ts` (sửa), `src/lib/storage/objects.ts` (sửa), `src/lib/storage/objects.test.ts` (sửa)
- **Tạo ra:**
  - `s3GetObjectBytes(config, key, opts?): Promise<Uint8Array | null>` (trả `null` khi 404).
  - `s3ListObjects(config, prefix, opts?): Promise<string[]>` (gọi S3 ListObjectsV2 `GET /<bucket>?list-type=2&prefix=...`, hỗ trợ `ContinuationToken`, parse `<Key>` và `<NextContinuationToken>` từ XML, trả về danh sách key đầy đủ; lưu ý `signS3Request` cần hỗ trợ `query` string sắp xếp chuẩn AWS SigV4 khi ký!).
  - `readObjectBytes(bucket: Bucket, objectPath: string): Promise<Uint8Array | null>` trong `objects.ts`.
  - `listObjects(bucket: Bucket, prefix: string): Promise<string[]>` trong `objects.ts` (với `local`: duyệt đệ quy thư mục `<storageRoot>/<bucket>/<prefix>` nếu tồn tại, trả về danh sách `objectPath` tương đối so với bucket, lọc bằng `isValidObjectPath`; với `s3`: gọi `s3ListObjects` với `${bucket}/${prefix}` và cắt bỏ `${bucket}/`).
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/storage/s3.test.ts src/lib/storage/objects.test.ts` → mọi test xanh.
- **AC:** AC 3, AC 4

### Bước 3 — Core Privacy (ZIP builder, retention, cleanup, export, account delete)

- [x] Xong
- **File:**
  - `src/lib/privacy/zip.ts` & `src/lib/privacy/zip.test.ts` (tạo)
  - `src/lib/privacy/retention.ts` (tạo)
  - `src/lib/privacy/cleanup.ts` & `src/lib/privacy/cleanup.test.ts` (tạo)
  - `src/lib/privacy/export.ts` (tạo)
  - `src/lib/privacy/account.ts` (tạo)
- **Tạo ra:**
  - `createZip(entries: readonly { name: string; data: Uint8Array }[]): Uint8Array` — chuẩn PKZIP STORE (method 0), UTF-8 flag `0x0800`, IEEE CRC32.
  - `VALID_RETENTION_DAYS = [0, 7, 30, 90] as const`, `parseRetentionDays(value: unknown): 0 | 7 | 30 | 90 | null`, `isDeleteAccountConfirmValid(value: unknown): boolean` (chuẩn hóa NFD bỏ dấu + lowercase + gom khoảng trắng === `"xoa tai khoan"`).
  - `cleanupExpiredRecordings(opts?): Promise<{ ok: boolean; runId: string; deletedFiles: number; clearedRows: number; errors: string[] }>` — chạy qua `system()`, ghi `recording_cleanup_run`, xóa từng file qua `deleteObject("recordings", path)`, chỉ clear `audio_path = null, audio_expires_at = null` cho dòng xóa file thành công, tiếp tục các file khác nếu 1 file lỗi.
  - `deleteAllUserRecordings(user: { id: string }): Promise<{ deletedFiles: number; clearedRows: number }>` — lấy danh sách `audio_path` từ DB (`withUser`) hợp nhất với `listObjects("recordings", `${user.id}/`)`, xóa từng file bằng `deleteObject("recordings", p)` (nếu 1 file lỗi thì throw), rồi cập nhật `speech_attempt set audio_path = null, audio_expires_at = null where user_id = $1 and audio_path is not null`.
  - `buildUserDataExportZip(user: { id: string; email: string }): Promise<{ filename: string; bytes: Uint8Array }>` — đọc toàn bộ bảng của người học qua `withUser` (`profile`, `lesson_progress`, `listen_pass`, `test_attempt`, `listening_test_result`, `summary_attempt`, `speech_attempt`, `phoneme_stat`, `vocab_item`, `vocab_lookup`, `daily_activity`, `score_report`), đọc các file `.wav` còn lưu (tối đa 50 file / 50 MB; bỏ qua file mất trên storage không throw), đóng gói `data.json` + `recordings/<name>.wav` bằng `createZip`.
  - `deleteUserAccount(user: { id: string }): Promise<{ deletedFiles: number }>` — gom tất cả object `recordings/<user.id>/` (DB + `listObjects`), xóa toàn bộ bằng `deleteObject("recordings", p)` (nếu xóa file lỗi → dừng, chưa xóa DB), sau đó chạy `system(db => db.query("delete from auth.users where id = $1", [user.id]))`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/privacy/` → mọi test xanh.
- **AC:** AC 1, AC 2, AC 3, AC 4

### Bước 4 — API Routes cho người học

- [x] Xong
- **File:**
  - `src/app/api/settings/recording-retention/route.ts` & `route.test.ts` (tạo)
  - `src/app/api/account/recordings/delete/route.ts` & `route.test.ts` (tạo)
  - `src/app/api/account/export/route.ts` & `route.test.ts` (tạo)
  - `src/app/api/account/delete/route.ts` & `route.test.ts` (tạo)
- **Làm gì:**
  - Mọi POST route kiểm tra `Origin` giống `src/app/api/progress/route.ts` (`resolveAppOrigin(new URL(request.url).origin)`), kiểm `getCurrentUser()`, đọc body giới hạn bằng `readLimited(request, 1024)`.
  - `POST /api/settings/recording-retention`: parse `retentionDays`, trong `withUser(user)` upsert `public.profile` (`recording_retention_days`, `recording_consent_at = coalesce(recording_consent_at, now())`); nếu `retentionDays > 0`, cập nhật `speech_attempt set audio_expires_at = created_at + make_interval(days => $2) where user_id = $1 and audio_path is not null`. Trả `200 { ok: true, retentionDays, consentAt }`.
  - `POST /api/account/recordings/delete`: gọi `deleteAllUserRecordings(user)`, trả `200 { ok: true, deletedFiles, clearedRows }`.
  - `GET /api/account/export`: kiểm `getCurrentUser()`, gọi `buildUserDataExportZip(user)`, trả `new Response(bytes, { status: 200, headers: { "Content-Type": "application/zip", "Content-Disposition": ..., "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } })`.
  - `POST /api/account/delete`: kiểm `isDeleteAccountConfirmValid(body.confirm)`, gọi `deleteUserAccount(user)`, xóa cookie `SESSION_COOKIE` qua `(await cookies()).delete(SESSION_COOKIE)`, trả `200 { ok: true }`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/app/api/settings/ src/app/api/account/` → mọi test xanh.
- **AC:** AC 1, AC 3, AC 4

### Bước 5 — Cron Route, `vercel.json`, `.env.example`

- [x] Xong
- **File:** `src/app/api/cron/cleanup-recordings/route.ts` & `route.test.ts` (tạo), `vercel.json` (tạo), `.env.example` (sửa)
- **Làm gì:**
  - `GET /api/cron/cleanup-recordings`: đọc `process.env.CRON_SECRET?.trim()`; nếu thiếu hoặc `< 16` ký tự → trả `503 { ok: false, error: "cron_not_configured" }` (fail-closed). Kiểm `Authorization` header bắt đầu bằng `"Bearer "`, so sánh phần token với `CRON_SECRET` bằng `timingSafeEqual` (so sánh độ dài trước để không throw); sai → `401 { ok: false, error: "unauthorized" }`. Hợp lệ → gọi `cleanupExpiredRecordings()` và trả `200` (hoặc `500` nếu throw).
  - `vercel.json`: `{ "crons": [{ "path": "/api/cron/cleanup-recordings", "schedule": "0 19 * * *" }] }`.
  - `.env.example`: thêm `CRON_SECRET=thay-bang-chuoi-ngau-nhien-it-nhat-32-ky-tu` kèm chú thích tiếng Việt.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/app/api/cron/` → mọi test xanh.
- **AC:** AC 2

### Bước 6 — Nội dung tiếng Việt & Trang `/privacy` + Link Footer

- [x] Xong
- **File:** `src/content/privacy.ts` (tạo), `src/app/privacy/page.tsx` (tạo), `src/components/footer.tsx` (sửa)
- **Làm gì:**
  - Tạo `src/content/privacy.ts` chứa toàn bộ copy tiếng Việt cho trang `/privacy`, thẻ Dữ liệu trên `/settings`, và hộp chọn lần đầu ghi âm.
  - Tạo `src/app/privacy/page.tsx` (Server Component, có `metadata = { title: "Chính sách riêng tư · NóiĐi" }`) theo mục 6.1.
  - Thêm link `"Chính sách riêng tư"` (`/privacy`) vào `src/components/footer.tsx`.
- **Skill:** `react-best-practices` (Server Component mặc định, không dùng `"use client"` cho `/privacy`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → đạt.
- **AC:** AC 5

### Bước 7 — UI `/settings` (Dữ liệu) & Hộp chọn lần đầu ghi âm trong `ShadowingStep`

- [x] Xong
- **File:**
  - `src/app/(app)/settings/data-privacy-card.tsx` (tạo) & `data-privacy-card.test.tsx` (tạo)
  - `src/app/(app)/settings/page.tsx` (sửa)
  - `src/features/shadowing/components/recording-consent-card.tsx` (tạo)
  - `src/features/shadowing/components/shadowing-step.tsx` (sửa) & `shadowing-step.test.tsx` (sửa)
  - `src/features/player/data.ts` (sửa), `src/features/listening/components/lesson-flow.tsx` (sửa), `src/app/(app)/lesson/[slug]/learn/page.tsx` (sửa)
- **Làm gì:**
  - Trong `src/app/(app)/settings/page.tsx`: truy vấn thêm `recording_retention_days` từ `public.profile` và đếm số bản ghi hiện có (`select count(*)::int as count from public.speech_attempt where user_id = $1 and audio_path is not null and (audio_expires_at is null or audio_expires_at > now())`), render `<DataPrivacyCard initialRetentionDays={...} initialRecordingCount={...} />`.
  - `DataPrivacyCard` (`"use client"`): thực hiện đúng mục 6.2 — 4 radio thời hạn (`0, 7, 30, 90`), nút Lưu thời hạn gọi `POST /api/settings/recording-retention`; nút Xóa toàn bộ bản ghi có bước xác nhận gọi `POST /api/account/recordings/delete` (cập nhật lại số bản ghi về 0); nút Tải dữ liệu gọi `<a href="/api/account/export" download>`; khối Vùng nguy hiểm mở form nhập `XÓA TÀI KHOẢN` → gọi `POST /api/account/delete` → `window.location.assign("/login?deleted=1")`; link tới `/privacy`.
  - Trong `getLearnLesson`: lấy thêm `recording_retention_days, recording_consent_at` từ `profile`, trả về `recordingRetentionDays` và `needsRecordingConsent: profile?.recording_consent_at == null`. Truyền qua `learn/page.tsx` → `LessonFlow` → `ShadowingStep`.
  - Trong `ShadowingStep`: khi `mode === "learner" && needsConsent`, render `<RecordingConsentCard initialRetentionDays={recordingRetentionDays} onSaved={() => setNeedsConsent(false)} />` ngay phía trên/dưới `MicCheckPanel`.
- **Skill:** `react-best-practices` (`async-parallel` khi truy vấn profile + count trên `/settings`), `composition-patterns`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/app/\(app\)/settings/ src/features/shadowing/components/shadowing-step.test.tsx` → mọi test xanh.
- **AC:** AC 1, AC 3, AC 4, AC 5

### Bước 8 — Ô Job xóa bản ghi trên `/admin/dashboard`

- [x] Xong
- **File:** `src/features/admin/data.ts` (sửa), `src/content/admin.ts` (sửa), `src/app/admin/dashboard/page.tsx` (sửa)
- **Làm gì:**
  - Thêm `getAdminRecordingCleanupStatus()` vào `src/features/admin/data.ts`: gọi `requireAdmin("/admin/dashboard")`, đọc dòng mới nhất từ `public.recording_cleanup_run` qua `withUser(user)` (`order by started_at desc limit 1`), trả `{ kind: "ok", data: AdminRecordingCleanupStatus | null } | { kind: "error" }`.
  - Thêm chuỗi tiếng Việt vào `src/content/admin.ts` (`recordingCleanup`).
  - Thêm section **Job xóa bản ghi** (`<Suspense fallback={loading}><RecordingCleanupStatus /></Suspense>`) trên `src/app/admin/dashboard/page.tsx` đúng mục 6.4.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → mọi test xanh.
- **AC:** AC 2

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC 1 · Mặc định 30 ngày, đổi 0/7/30/90, lần đầu ghi âm | unit + pgTAP | `recording-retention/route.test.ts`, `shadowing-step.test.tsx`, `22_recording_privacy_cleanup.test.sql` | Từ chối giá trị ngoài 0/7/30/90; lưu `recording_consent_at`; hiện thẻ lần đầu ghi âm |
| AC 2 · Cron xóa quá hạn + log dashboard admin | unit + pgTAP | `cleanup.test.ts`, `cleanup-recordings/route.test.ts`, `22_recording_privacy_cleanup.test.sql` | Xóa đúng file quá hạn, giữ file chưa hết hạn, ghi `recording_cleanup_run` |
| AC 3 · Xóa tài khoản xóa `auth.users` + `recordings/<user_id>/` | unit + pgTAP | `account/delete/route.test.ts`, `22_recording_privacy_cleanup.test.sql` | Sai chuỗi xác nhận → 400; hợp lệ → xóa mọi file storage + xóa `auth.users` + xóa cookie; cascade mọi bảng |
| AC 4 · Tải về dữ liệu JSON + audio `.wav` | unit | `zip.test.ts`, `account/export/route.test.ts` | ZIP hợp lệ chứa `data.json` + `recordings/*.wav`; thiếu file trên storage không gây 500 |
| AC 5 · Trang `/privacy` | UI / render | `data-privacy-card.test.tsx`, Playwright UI check | Link `/privacy` hoạt động, nội dung rõ Azure/LLM/NĐ 13 |
| Trọng tâm 1 · Cron fail-closed khi thiếu `CRON_SECRET` hoặc sai token | unit | `cleanup-recordings/route.test.ts` | Thiếu env → 503; sai/thiếu header → 401 |
| Trọng tâm 2 · Client gửi `userId` người khác | unit | `recording-retention/route.test.ts`, `account/delete/route.test.ts`, `account/recordings/delete/route.test.ts` | Chỉ dùng `user.id` từ session, bỏ qua `userId` trong body |
| Trọng tâm 3 · Người học thường đọc `recording_cleanup_run` | pgTAP | `22_recording_privacy_cleanup.test.sql` | RLS chặn SELECT/INSERT/UPDATE/DELETE cho non-admin |
| Trọng tâm 4 · Lỗi xóa 1 file trong cron | unit | `cleanup.test.ts` | Ghi `status = 'error'`, giữ nguyên `audio_path` dòng lỗi, vẫn xóa các file còn lại |
| Trọng tâm 5 · Storage `listObjects` & `readObjectBytes` | unit | `objects.test.ts`, `s3.test.ts` | Đọc/liệt kê `local` + S3 ListObjectsV2 phân trang `ContinuationToken` |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

Ngoài sandbox (điều phối viên):
```bash
npm run db:reset
npm run db:types
node scripts/agents/verify.mjs db
node scripts/agents/verify.mjs build
```

## 10. Không được làm

- Không sửa file trong `.agents/plugins/noidi/scripts/safety-guard*` hoặc `.claude/settings.json`.
- Không thêm gói npm mới vào `package.json`.
- Không ghi `user_id` hay `audio_path` vào bảng `recording_cleanup_run`.
- Không commit trong pha implement.

## 11. Câu hỏi còn mở

(Không có)
