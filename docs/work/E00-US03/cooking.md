---
id: E00-US03
status: implemented
implementer: codex
updated: 2026-11-03
pr: https://github.com/votuandi/noidi/pull/4
---

# Cooking · E00-US03 · Cơ sở dữ liệu, lưu trữ và phân quyền

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Spec sai hoặc không làm được → dừng và báo ở mục **Chặn**. Không commit.

## 1. Phạm vi

**Làm:**

- Script sinh/kiểm tra `supabase/seed.sql` từ 2 bài seed; script tải media seed lên bucket `lessons`; script sinh/kiểm tra kiểu DB.
- Lệnh npm `db:*`; bước `seed` và `db` trong `scripts/agents/verify.mjs`.
- `src/lib/supabase/`: kiểu DB sinh tự động, client có kiểu, helper URL ký cho `recordings` + unit test.
- Test pgTAP cho mọi bảng, cho storage, cho seed.
- CI job `db`; `.env.example`; tài liệu (README, `docs/context/architecture.md`, `docs/context/conventions.md`, `docs/agents/setup.md`).

**Không làm:**

- Đăng nhập, `@supabase/ssr`, tạo `profile` khi đăng ký (E00-US02). Staging/production (E08). Lệnh `lesson publish` (E01-US05). Cột admin, thời hạn bản ghi (E01-US05, E07-US04). Không có UI.

## 2. Chuẩn bị (điều phối viên đã làm — có sẵn trong cây làm việc)

| Loại | Tên | Phiên bản / giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| npm (dev) | `supabase` | `2.121.0` (chính xác) | CLI; chạy bằng `node node_modules/supabase/dist/supabase.js …` |
| npm | `@supabase/supabase-js` | `2.118.0` (chính xác) | Đã cài |
| env | `NEXT_PUBLIC_SUPABASE_URL` | `http://127.0.0.1:54321` | Bước 7 thêm vào `.env.example` |
| env | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_xxx` | Khóa công khai (tên local: `PUBLISHABLE_KEY`) |
| env | `SUPABASE_SECRET_KEY` | `sb_secret_xxx` | Chỉ dùng ở server/script (tên local: `SECRET_KEY`) |
| Dịch vụ | Docker + Supabase local | `npx supabase start` | Sandbox Codex **không có Docker**: các bước cần DB do điều phối viên chạy khi xác minh |

File **đã có, đã kiểm trên Supabase local — không sửa** (trừ khi test chỉ ra lỗi; khi đó ghi vào mục Chặn):

| Đường dẫn | Nội dung |
| --- | --- |
| `supabase/config.toml` | `supabase init`; `site_url = "http://localhost:8050"`; bucket `lessons` (public) và `recordings` (private); `[analytics] enabled = false` |
| `supabase/.gitignore` | Do CLI tạo (`.branches`, `.temp`, …) |
| `supabase/migrations/20261103120000_core_schema.sql` | 12 bảng, ràng buộc, index, trigger `updated_at`, bật RLS |
| `supabase/migrations/20261103120100_rls_and_storage.sql` | Policy cho mọi bảng; insert 2 bucket vào `storage.buckets`; policy `storage.objects` cho `recordings` |
| `supabase/seed/lessons/standup-delay-b1/v1/{lesson.json,audio.m4a}` | Bài seed 1 (6 câu, 17,1 s), hợp lệ schema, timestamp TTS thật |
| `supabase/seed/lessons/repeat-on-call-b1/v1/{lesson.json,audio.m4a}` | Bài seed 2 (7 câu, 28,0 s), hợp lệ schema |
| `supabase/seed/tts/synthesize.ps1`, `supabase/seed/tts/build-audio.mjs` | Tạo lại audio + timestamp bằng TTS Windows (chạy tay, chỉ Windows) |
| `supabase/seed.sql` | Bản tạm do điều phối viên viết; Bước 1 sinh lại bằng script |
| `src/lib/supabase/database.types.ts` | Kiểu DB đã sinh từ 2 migration (banner + output CLI, LF) |

Sự thật đã kiểm trên máy (để bạn không phải đoán):

- `supabase start` / `supabase db reset` chạy migration rồi `supabase/seed.sql`; bucket trong `config.toml` được tạo/cập nhật.
- CLI tải `objects_path` với MIME `application/octet-stream` → bucket từ chối; vì vậy media seed được tải bằng script riêng (Bước 2) với `contentType` đúng.
- `supabase status -o json` in JSON ra stdout với các khóa `API_URL`, `PUBLISHABLE_KEY`, `SECRET_KEY`, `DB_URL` (dòng "A new version…" in ra stderr).
- `supabase gen types typescript --local` in kiểu ra stdout, xuống dòng LF, ~370 dòng, gồm schema `public` và `graphql_public`.
- `supabase test db` chạy mọi `supabase/tests/*.sql` bằng pg_prove; pgTAP có sẵn (không cần `create extension`). Trong test: chèn `auth.users (id, email)` và `storage.objects (bucket_id, name, owner_id)` bằng quyền postgres được; giả lập người dùng bằng `set local role authenticated; set local request.jwt.claims = '{"sub":"<uuid>","role":"authenticated"}';`. Vi phạm RLS khi insert → SQLSTATE `42501`.
- `@supabase/supabase-js`: upload với `contentType: "audio/mp4"` vào `lessons` → URL public `/<API_URL>/storage/v1/object/public/lessons/<path>` trả 200, `content-type: audio/mp4`. URL public của `recordings` trả 400. User A ký URL cho object của B → lỗi "Object not found".

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `supabase/scripts/lib.mjs` | tạo | Hàm dùng chung: đường dẫn, đọc bài seed, validate, đọc `supabase status` | 1 |
| `supabase/scripts/seed-sql.mjs` | tạo | Sinh / `--check` `supabase/seed.sql` | 1 |
| `supabase/seed.sql` | sửa (sinh lại) | Insert 2 bài published | 1 |
| `supabase/scripts/seed-storage.mjs` | tạo | Tải media seed lên bucket `lessons` | 2 |
| `supabase/scripts/db-types.mjs` | tạo | Sinh / `--check` kiểu DB | 3 |
| `package.json` | sửa | Lệnh `db:*`, `check` thêm `seed` | 4 |
| `scripts/agents/verify.mjs` | sửa | Bước `seed`, `db` | 4 |
| `eslint.config.mjs` | sửa | Bỏ qua file kiểu sinh tự động | 5 |
| `src/lib/supabase/database.types.ts` | tạo (sinh) | Kiểu DB | 5 |
| `src/lib/supabase/client.ts` | tạo | Client có kiểu | 5 |
| `src/lib/supabase/recordings.ts` | tạo | Đường dẫn + URL ký ≤ 1 giờ | 5 |
| `src/lib/supabase/recordings.test.ts` | tạo | Unit test helper | 5 |
| `supabase/tests/00_schema.test.sql` | tạo | Bảng, RLS bật, bucket | 6 |
| `supabase/tests/01_lessons.test.sql` | tạo | Quyền đọc/ghi bài học, `vn_error_rule` | 6 |
| `supabase/tests/02_user_data.test.sql` | tạo | A không đụng được dữ liệu B (8 bảng + `score_report`) | 6 |
| `supabase/tests/03_storage.test.sql` | tạo | Policy `recordings` | 6 |
| `supabase/tests/04_seed.test.sql` | tạo | 2 bài seed đầy đủ | 6 |
| `.github/workflows/ci.yml` | sửa | Job `db` | 7 |
| `.env.example` | sửa | 3 biến Supabase | 7 |
| `README.md`, `docs/context/architecture.md`, `docs/context/conventions.md`, `docs/agents/setup.md` | sửa | Tài liệu | 8 |

## 4. Dữ liệu

Migration đã có (xem bảng mục 2). Tóm tắt để viết test:

| Bảng | Khóa | Cột NOT NULL không có default (phải truyền khi insert) | Policy |
| --- | --- | --- | --- |
| `lesson` | `id uuid` (default), `slug` unique | `slug, title, topic, cefr, accent, duration_ms, wpm, media, source, license` | anon+authenticated select khi `status='published'`; không ai ghi trừ service role |
| `lesson_content` | `(lesson_id, version)` | `lesson_id, version, payload` | select khi bài cha published |
| `profile` | `user_id` | `user_id` | chủ nhân: select/insert/update/delete |
| `lesson_progress` | `(user_id, lesson_id)` | `user_id, lesson_id, step` | chủ nhân: 4 thao tác |
| `test_attempt` | `id` (default) | `user_id, lesson_id, type ('mcq'/'gap'/'dictation'), answers, score (0–100)` | chủ nhân: 4 thao tác |
| `summary_attempt` | `id` | `user_id, lesson_id, text, lang ('vi'/'en')` | chủ nhân: 4 thao tác |
| `speech_attempt` | `id` | `user_id, lesson_id, segment_id ('^s[1-9][0-9]*$'), mode`; `audio_path` null hoặc bắt đầu bằng `<user_id>/` | chủ nhân: 4 thao tác |
| `phoneme_stat` | `(user_id, phoneme)` | `user_id, phoneme` | chủ nhân: 4 thao tác |
| `vocab_item` | `id` | `user_id, term` | chủ nhân: 4 thao tác |
| `daily_activity` | `(user_id, date)` | `user_id, date` | chủ nhân: 4 thao tác |
| `vn_error_rule` | `id` | `match, title_vi, explain_vi, tip_vi` | anon+authenticated select; không ai ghi trừ service role |
| `score_report` | `id` | `attempt_id → speech_attempt, user_id, reason` | chủ nhân select; insert khi `user_id` là mình **và** `attempt_id` là lượt chấm của mình |

Storage: bucket `lessons` (public, 50 MiB, MIME `audio/mp4`, `video/mp4`, `application/json`); `recordings` (private, 10 MiB, `audio/wav`), policy `insert/select/delete` cho `authenticated` khi `(storage.foldername(name))[1] = auth.uid()::text`.

Quy ước đường dẫn trong bucket `lessons`: `<slug>/v<version>/<file>`. Cột `lesson.media` lưu đường dẫn trong bucket: `{"audio": "<slug>/v1/audio.m4a", "video": null}`; còn `payload.media.audio` giữ tên file tương đối như trong `lesson.json`.

## 5. API / hợp đồng

Không có route mới. Hợp đồng TypeScript trong `src/lib/supabase/` (Bước 5):

```ts
// client.ts
export type AppSupabaseClient = SupabaseClient<Database>;
export function createPublicSupabaseClient(): AppSupabaseClient;

// recordings.ts
export const RECORDINGS_BUCKET = "recordings";
export const MAX_SIGNED_URL_SECONDS = 3600;
export function recordingPath(userId: string, fileName: string): string;
export function isOwnRecordingPath(userId: string, path: string): boolean;
export function clampSignedUrlSeconds(seconds: number): number;
export async function createRecordingSignedUrl(
  client: AppSupabaseClient, userId: string, path: string, expiresInSeconds?: number,
): Promise<string>;
```

## 6. UI spec

Story không có giao diện.

## 7. Các bước thực hiện

### Bước 1 — Sinh `supabase/seed.sql` từ bài seed

- [x] Xong
- **File:** `supabase/scripts/lib.mjs` (tạo), `supabase/scripts/seed-sql.mjs` (tạo), `supabase/seed.sql` (sinh lại).
- **`lib.mjs`** — ES module, chỉ dùng `node:*` và `ajv` (đã có trong `node_modules`):

```js
export const ROOT;            // gốc repo (path.resolve(dirname(import.meta.url), "../.."))
export const SEED_DIR;        // <ROOT>/supabase/seed/lessons
export function listSeedLessons();
// → mảng { slug, version, dir, lesson } sắp theo slug tăng dần, đọc mọi
//   supabase/seed/lessons/<slug>/v<n>/lesson.json (n nguyên ≥ 1). Kiểm tra:
//   lesson.id === slug; validate bằng Ajv với packages/lesson-schema/lesson.schema.json
//   (new Ajv({ allErrors: true, strict: true, allowUnionTypes: true }) — giống
//   packages/lesson-schema/scripts/check.mjs); file media.audio tồn tại trong dir.
//   Sai → throw Error("<slug>/v<n>: <instancePath> <message>; …").
export function listSeedFiles();
// → mảng { localPath, objectPath, contentType } cho mọi file trong SEED_DIR (đệ quy),
//   objectPath = đường dẫn tương đối dùng "/" (ví dụ "standup-delay-b1/v1/audio.m4a").
//   contentType theo đuôi: .m4a → "audio/mp4", .mp4 → "video/mp4", .json → "application/json";
//   đuôi khác → throw.
export function supabaseStatus();
// → { apiUrl, secretKey, publishableKey }. Ưu tiên env SUPABASE_URL + SUPABASE_SECRET_KEY
//   (+ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY); thiếu thì chạy
//   execFileSync(process.execPath, [ROOT/node_modules/supabase/dist/supabase.js, "status", "-o", "json"],
//   { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) và đọc API_URL, SECRET_KEY,
//   PUBLISHABLE_KEY. Lỗi → throw Error("Supabase local chưa chạy — chạy npm run db:start").
```

- **`seed-sql.mjs`**: `node supabase/scripts/seed-sql.mjs` ghi `supabase/seed.sql`; `--check` so nội dung sinh ra với file hiện có (chuẩn hóa `\r\n` → `\n`), lệch → in `LỖI  supabase/seed.sql lệch với supabase/seed/lessons — chạy npm run db:seed:sql` và thoát 1; khớp → in `ĐẠT  seed.sql khớp 2 bài seed` (số bài thật) và thoát 0. Lỗi validate → in `LỖI  <message>`, thoát 1.
- **Định dạng `seed.sql`** (LF, kết thúc bằng một `\n`, xác định — chạy hai lần ra cùng nội dung):

```sql
-- Sinh tự động bởi supabase/scripts/seed-sql.mjs từ supabase/seed/lessons — không sửa tay.
-- Chạy sau migration trong `supabase db reset`. Media tải lên bucket `lessons` bằng npm run db:seed:storage.

-- <slug> v<version>
with l as (
  insert into public.lesson (slug, title, topic, cefr, accent, duration_ms, wpm, media, source, license, status, version)
  values ('<slug>', '<title>', '<topic>', '<cefr>', '<accent>', <durationMs>, <wpm>, '<media json>'::jsonb, '<source>', '<license>', 'published', <version>)
  returning id
)
insert into public.lesson_content (lesson_id, version, payload)
select id, <version>, '<JSON.stringify(lesson)>'::jsonb from l;
```

  Chuỗi SQL: bọc `'…'`, nhân đôi mọi `'` bên trong. `<media json>` = `JSON.stringify({ audio: "<slug>/v<version>/" + lesson.media.audio, video: lesson.media.video ? "<slug>/v<version>/" + lesson.media.video : null })`. Mỗi bài cách nhau một dòng trống. Nếu một slug có nhiều thư mục `v<n>`, chỉ bản lớn nhất được insert vào `lesson` (version = n) nhưng mọi bản đều insert vào `lesson_content` — hiện chỉ có `v1`, viết đơn giản: lấy bản lớn nhất cho `lesson`, bỏ qua bản cũ (ghi chú comment trong code).
- **Kiểm tra xong bước:** `node supabase/scripts/seed-sql.mjs && node supabase/scripts/seed-sql.mjs --check` → in `ĐẠT …`, thoát 0. Sửa tạm một ký tự trong `supabase/seed.sql` → `--check` thoát 1; sinh lại.
- **AC:** 3

### Bước 2 — Tải media seed lên bucket `lessons`

- [x] Xong
- **File:** `supabase/scripts/seed-storage.mjs` (tạo).
- **Làm gì:** `supabaseStatus()` → `createClient(apiUrl, secretKey, { auth: { persistSession: false, autoRefreshToken: false } })` từ `@supabase/supabase-js`. Với mỗi file của `listSeedFiles()`: `storage.from("lessons").upload(objectPath, fs.readFileSync(localPath), { contentType, upsert: true })`; lỗi → throw. Sau khi tải, với mỗi bài của `listSeedLessons()`: `fetch(getPublicUrl("<slug>/v<n>/" + lesson.media.audio))` phải trả 200 và `content-type` bắt đầu bằng `audio/mp4`, sai → throw. In `ĐẠT  tải <số> file lên bucket lessons; audio public đọc được`. Lỗi → `LỖI  <message>`, thoát 1.
- **Kiểm tra xong bước:** `node --check supabase/scripts/seed-storage.mjs` → thoát 0 (chạy thật cần Docker: điều phối viên chạy `npm run db:reset`).
- **AC:** 2, 3

### Bước 3 — Sinh và kiểm tra kiểu DB

- [x] Xong
- **File:** `supabase/scripts/db-types.mjs` (tạo).
- **Làm gì:** chạy `execFileSync(process.execPath, [<ROOT>/node_modules/supabase/dist/supabase.js, "gen", "types", "typescript", "--local"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 16 * 1024 * 1024 })`. Nội dung = banner + stdout chuẩn hóa `\r\n` → `\n`, bỏ khoảng trắng cuối file rồi thêm đúng một `\n`. Banner (2 dòng đầu file):

```ts
// Sinh tự động bởi `npm run db:types` (supabase gen types typescript --local) — không sửa tay.
// CI so file này với DB dựng từ supabase/migrations; lệch thì chạy lại lệnh trên.
```

  Không tham số → ghi `src/lib/supabase/database.types.ts`, in `ĐẠT  đã ghi src/lib/supabase/database.types.ts`. `--check` → so với file (chuẩn hóa `\r\n`), lệch → `LỖI  src/lib/supabase/database.types.ts lệch với migration — chạy npm run db:types`, thoát 1; khớp → `ĐẠT  kiểu DB khớp migration`. CLI lỗi (DB chưa chạy) → `LỖI  không sinh được kiểu: Supabase local chưa chạy — chạy npm run db:start`, thoát 1.
- **Kiểm tra xong bước:** `node --check supabase/scripts/db-types.mjs` → thoát 0.
- **AC:** 4

### Bước 4 — Lệnh npm và bước xác minh

- [x] Xong
- **File:** `package.json`, `scripts/agents/verify.mjs`.
- **`package.json` → `scripts`** (giữ nguyên thứ tự hiện có, thêm sau `pipeline:test`; sửa `check`):

```json
"db:start": "supabase start",
"db:stop": "supabase stop",
"db:reset": "supabase db reset && node supabase/scripts/seed-storage.mjs",
"db:seed:sql": "node supabase/scripts/seed-sql.mjs",
"db:seed:storage": "node supabase/scripts/seed-storage.mjs",
"db:types": "node supabase/scripts/db-types.mjs",
"db:test": "supabase test db",
"db:check": "node scripts/agents/verify.mjs db",
"check": "node scripts/agents/verify.mjs lint types test schema seed pipeline"
```

- **`verify.mjs`:** code hiện tại:

```js
const STEPS = {
  lint: [["node_modules/eslint/bin/eslint.js"]],
  ...
  schema: [["packages/lesson-schema/scripts/check.mjs"]],
  pipeline: [[PYTHON, "-m", "pytest"]],
  build: [[NEXT, "build"]],
};
```

  Thêm sau `schema`:

```js
  seed: [["supabase/scripts/seed-sql.mjs", "--check"]],
  // Cần Docker và Supabase local đang chạy (npm run db:start); không chạy được trong sandbox Codex.
  db: [[SUPABASE, "test", "db"], ["supabase/scripts/db-types.mjs", "--check"]],
```

  với `const SUPABASE = "node_modules/supabase/dist/supabase.js";` đặt cạnh `NEXT`. Chạy không tham số **không** gồm `db` (cần Docker): đổi `for (const name of names.length ? names : Object.keys(STEPS))` thành dùng `DEFAULT_STEPS = Object.keys(STEPS).filter((n) => n !== "db")`. Cập nhật comment đầu file: dòng mặc định thành `-> lint, types, test, schema, seed, pipeline, build` và thêm dòng `//   node scripts/agents/verify.mjs db              -> pgTAP + kiểu DB (cần Docker, npm run db:start)`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs seed` → `ĐẠT`; `node scripts/agents/verify.mjs nope` → thoát 2 và danh sách bước có `seed, db`.
- **AC:** 3, 4

### Bước 5 — `src/lib/supabase/`

- [x] Xong
- **`eslint.config.mjs`:** trong `globalIgnores([...])` thêm `"src/lib/supabase/database.types.ts",` ngay sau `"packages/lesson-schema/src/lesson.generated.ts",`.
- **`database.types.ts`:** sandbox không có Docker nên không tự sinh được. Điều phối viên đã đặt sẵn file này đúng định dạng của Bước 3 (banner + output CLI) — không sửa; nếu chưa có, **dừng và báo Chặn**, không tự viết tay.
- **`client.ts`:**

```ts
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export type AppSupabaseClient = SupabaseClient<Database>;

/** Client chỉ dùng khóa công khai (đọc bài published, gọi API theo RLS). Dùng được ở server và trình duyệt. */
export function createPublicSupabaseClient(): AppSupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (xem .env.example)");
  }
  return createClient<Database>(url, key);
}
```

- **`recordings.ts`:**
  - `RECORDINGS_BUCKET = "recordings"`, `MAX_SIGNED_URL_SECONDS = 3600`.
  - `recordingPath(userId, fileName)`: `userId` phải khớp `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`, `fileName` phải khớp `/^[A-Za-z0-9._-]+\.wav$/` và không bắt đầu bằng `.`; sai → `throw new Error("Đường dẫn bản ghi không hợp lệ")`. Trả `${userId}/${fileName}`.
  - `isOwnRecordingPath(userId, path)`: `true` khi `path` có đúng 2 phần tách bởi `/`, phần đầu đúng bằng `userId` và `recordingPath(userId, phần sau)` không throw.
  - `clampSignedUrlSeconds(seconds)`: không phải số hữu hạn → `MAX_SIGNED_URL_SECONDS`; còn lại `Math.min(MAX, Math.max(1, Math.floor(seconds)))`.
  - `createRecordingSignedUrl(client, userId, path, expiresInSeconds = MAX_SIGNED_URL_SECONDS)`: `!isOwnRecordingPath` → throw `"Không được truy cập bản ghi của người khác"`; gọi `client.storage.from(RECORDINGS_BUCKET).createSignedUrl(path, clampSignedUrlSeconds(expiresInSeconds))`; `error` → throw `new Error(error.message)`; trả `data.signedUrl`.
- **`recordings.test.ts`** (Vitest, `describe`/`it`/`expect` từ `vitest`). Client giả: object `{ storage: { from: (bucket) => ({ createSignedUrl: vi.fn(async (path, sec) => ({ data: { signedUrl: \`https://x/${bucket}/${path}?e=${sec}\` }, error: null })) }) } }` ép kiểu `as unknown as AppSupabaseClient`. Ca:
  1. `recordingPath(uuid, "a1.wav")` → `"<uuid>/a1.wav"`.
  2. `recordingPath("abc", "a.wav")`, `recordingPath(uuid, "../x.wav")`, `recordingPath(uuid, "a.mp3")` → throw.
  3. `isOwnRecordingPath(uuidA, "<uuidB>/a.wav")` → false; `"<uuidA>/a.wav"` → true; `"<uuidA>/sub/a.wav"` → false.
  4. `clampSignedUrlSeconds(7200)` → 3600; `(60)` → 60; `(0)` → 1; `(NaN)` → 3600.
  5. `createRecordingSignedUrl(client, uuidA, "<uuidA>/a.wav", 7200)` → gọi `createSignedUrl` với `3600`, bucket `"recordings"`, trả URL.
  6. `createRecordingSignedUrl(client, uuidA, "<uuidB>/a.wav")` → reject, `createSignedUrl` không được gọi.
  7. Client trả `{ data: null, error: { message: "Object not found" } }` → reject với `"Object not found"`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → đạt.
- **AC:** 2, 4

### Bước 6 — Test pgTAP

- [ ] Xong
- **File:** `supabase/tests/00_schema.test.sql` … `04_seed.test.sql` (tạo). Mỗi file: `begin; select plan(N); … select * from finish(); rollback;`. Dữ liệu dựng bằng quyền postgres trước khi `set local role`. Dùng 2 user cố định trong mọi file:
  - A = `'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'` (`a@test.local`), B = `'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'` (`b@test.local`), chèn `insert into auth.users (id, email) values (...)`.
  - Đóng vai A: `set local role authenticated; set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';`. Đóng vai khách: `set local role anon; set local request.jwt.claims = '{"role":"anon"}';`. Quay lại postgres: `reset role;`.
  - Bài có sẵn từ seed: `(select id from public.lesson where slug = 'standup-delay-b1')`.
- **`00_schema.test.sql`:**
  - `has_table('public', '<bảng>', …)` cho đủ 12 bảng (mục 4).
  - `is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity), 0, 'mọi bảng public bật RLS')`.
  - `is((select count(*)::int from pg_tables t where schemaname = 'public' and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.tablename)), 0, 'mọi bảng public có ít nhất một policy')`.
  - `results_eq('select id, public from storage.buckets where id in (''lessons'', ''recordings'') order by id', $$values ('lessons'::text, true), ('recordings'::text, false)$$, …)`.
- **`01_lessons.test.sql`** (postgres chèn một bài `draft` slug `draft-only` + `lesson_content` của nó; một dòng `vn_error_rule`):
  - anon: thấy đúng 2 bài (`count(*) from lesson` = 2), không thấy `draft-only`; `lesson_content` của `draft-only` = 0 dòng; `vn_error_rule` = 1 dòng.
  - A: thấy 2 bài; `throws_ok` insert vào `lesson` → `'42501'`; `update public.lesson set title = 'x'` → sau `reset role`, title không đổi (`is`); `throws_ok` insert `vn_error_rule` → `'42501'`; `throws_ok` insert `lesson_content` → `'42501'`.
- **`02_user_data.test.sql`:** postgres chèn cho cả A và B một dòng ở mỗi bảng `profile, lesson_progress, test_attempt, summary_attempt, speech_attempt, phoneme_stat, vocab_item, daily_activity` (giá trị hợp lệ theo mục 4; `speech_attempt` của B có id cố định `'cccccccc-cccc-4ccc-8ccc-cccccccccccc'`, của A `'dddddddd-dddd-4ddd-8ddd-dddddddddddd'`), và `score_report` của B cho attempt của B. Với **mỗi** bảng trong 8 bảng, đóng vai A:
  - `is((select count(*)::int from public.<bảng>), 1, '<bảng>: A chỉ thấy dòng của mình')` và `is((select count(*)::int from public.<bảng> where user_id = '<B>'), 0, …)`.
  - `throws_ok($$insert into public.<bảng> (… user_id = B …)$$, '42501', null, '<bảng>: A không thêm dòng cho B')`.
  - Cập nhật và xóa dòng của B (`update … where user_id = B`, `delete … where user_id = B`), rồi `reset role` và kiểm tra dòng của B còn nguyên (`is` count = 1 và giá trị cột đã thử sửa không đổi).
  - anon: `is((select count(*)::int from public.<bảng>), 0, …)`.
  - `score_report`: A thấy 0 dòng; `throws_ok` A insert report cho attempt của B (user_id = A) → `'42501'`; `lives_ok` A insert report cho attempt của A.
  - `speech_attempt`: `throws_ok` (bằng postgres) insert `audio_path = '<B>/x.wav'` với `user_id = A` → `'23514'` (vi phạm check).
  - Viết tường minh từng bảng (không dùng SQL động) để thông báo lỗi rõ. Đặt `plan(N)` đúng số assert.
- **`03_storage.test.sql`:** postgres chèn `storage.objects (bucket_id, name, owner_id)` = `('recordings', '<B>/b.wav', '<B>')`. Đóng vai A:
  - `lives_ok` insert `('recordings', '<A>/a.wav')`.
  - `throws_ok` insert `('recordings', '<B>/x.wav')` → `'42501'`; `throws_ok` insert `('recordings', 'khong-co-thu-muc.wav')` → `'42501'`; `throws_ok` insert `('lessons', 'x/v1/audio.m4a')` → `'42501'`.
  - `is(count recordings thấy được, 1)` (chỉ `<A>/a.wav`).
  - `delete from storage.objects where name = '<B>/b.wav'` rồi `reset role` → object của B còn (`is` count = 1).
  - anon: `is(count from storage.objects where bucket_id = 'recordings', 0)`.
- **`04_seed.test.sql`:**
  - `results_eq('select slug from public.lesson where status = ''published'' order by slug', $$values ('repeat-on-call-b1'::text), ('standup-delay-b1'::text)$$, …)`.
  - Với mỗi bài: có `lesson_content` đúng `version = lesson.version`; `jsonb_array_length(payload->'segments') > 0`; `jsonb_array_length(payload->'segments'->0->'words') > 0`; `jsonb_array_length(payload->'tests'->'mcq') >= 3`; `payload->'tests' ? 'gaps'` và `? 'dictation'` và `? 'summary'`; `media->>'audio' = slug || '/v1/audio.m4a'`; `payload->>'id' = slug`.
- **Kiểm tra xong bước:** sandbox không có Docker → không chạy được; ghi rõ trong báo cáo. Điều phối viên chạy `npm run db:reset && node scripts/agents/verify.mjs db`.
- **AC:** 1, 2, 3

### Bước 7 — CI và biến môi trường

- [x] Xong
- **`.github/workflows/ci.yml`:** thêm job sau job `pipeline` (giữ nguyên hai job cũ):

```yaml
  db:
    name: db
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - name: Khởi động Supabase local
        run: npx supabase start -x realtime,studio,mailpit,edge-runtime,logflare,vector,supavisor,imgproxy
      - name: Test RLS (pgTAP)
        run: npx supabase test db
      - name: Kiểm tra kiểu DB
        run: node supabase/scripts/db-types.mjs --check
      - name: Kiểm tra seed
        run: node supabase/scripts/seed-sql.mjs --check
      - name: Tải media seed
        run: node supabase/scripts/seed-storage.mjs
```

- **`.env.example`:** thay dòng `# Hiện chưa có biến nào. …` bằng:

```dotenv
# Story thêm biến mới thì ghi tên và giá trị giả vào đây.

# Supabase. Local: chạy `npm run db:start` rồi `npx supabase status` để lấy giá trị thật.
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxx
# Chỉ dùng ở server và script; không bao giờ đặt tiền tố NEXT_PUBLIC_.
SUPABASE_SECRET_KEY=sb_secret_xxx
```

- **Kiểm tra xong bước:** `node -e "require('fs').readFileSync('.github/workflows/ci.yml','utf8').includes('supabase test db')||process.exit(1)"` → thoát 0.
- **AC:** 4

### Bước 8 — Tài liệu

- [x] Xong
- **`README.md`:**
  - Mục "Chạy local": thêm đoạn sau khối lệnh hiện có:

```md
### Cơ sở dữ liệu local (Supabase)

Cần Docker Desktop đang chạy. Lần đầu tải image mất vài phút.

```bash
npm run db:start      # Supabase local: API http://127.0.0.1:54321, Studio http://127.0.0.1:54323
npm run db:reset      # dựng lại DB từ migration + seed 2 bài mẫu (audio, transcript, bài test)
npx supabase status   # lấy URL và khóa để điền .env.local
```
```

  - Bảng lệnh: thêm các dòng `npm run db:reset` (dựng lại DB local + seed), `npm run db:types` (sinh `src/lib/supabase/database.types.ts` sau khi thêm migration), `npm run db:check` (pgTAP + kiểu DB khớp migration; cần DB đang chạy), `npm run db:stop`.
  - Bảng "Cấu trúc": thêm `supabase/` — config, migration SQL, test pgTAP, seed (2 bài mẫu + script TTS tạo lại audio); `src/lib/supabase/` — client và kiểu DB.
  - Mục CI: thêm job `db` (pgTAP, kiểu DB, seed).
- **`docs/context/architecture.md`:**
  - "Hiện trạng repo": thay `Chưa có: DB, đăng nhập, E2E.` bằng hai gạch đầu dòng: `Supabase local (CLI 2.121.0 qua npm, Docker): 12 bảng có RLS trong supabase/migrations/, test pgTAP trong supabase/tests/, seed 2 bài trong supabase/seed/; kiểu DB ở src/lib/supabase/database.types.ts (CI job db kiểm tra lệch).` và `Chưa có: đăng nhập, E2E.`
  - "Dữ liệu (tóm tắt)": thêm `Storage: bucket lessons công khai, đường dẫn <slug>/v<version>/<file>, lesson.media lưu đường dẫn trong bucket; bucket recordings riêng tư, đường dẫn <user_id>/<file>.wav, chỉ đọc qua createRecordingSignedUrl() (≤ 1 giờ) trong src/lib/supabase/recordings.ts.` và `Ghi bài học, vn_error_rule: chỉ service role. Dữ liệu người dùng: chủ nhân (user_id = auth.uid()); khóa ngoại tới auth.users ON DELETE CASCADE.`
  - "Bí mật và môi trường": thêm `Supabase: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (công khai), SUPABASE_SECRET_KEY (chỉ server/script).`
- **`docs/context/conventions.md`:**
  - Mục "Kiểm thử": thêm `RLS: pgTAP trong supabase/tests/NN_<tên>.test.sql; mỗi bảng mới có test "A không đọc/sửa/xóa được dữ liệu B". Chạy: npm run db:test.` và `Thêm migration → npm run db:reset rồi npm run db:types, commit cả database.types.ts.`
  - Bảng "Lệnh": thêm dòng `DB local | npm run db:start · npm run db:reset · npm run db:types · npm run db:check`.
- **`docs/agents/setup.md`** mục "5. Thử nhanh": dòng `node scripts/agents/verify.mjs   # lint, types, test, schema, pipeline, build` đổi chú thích thành `# lint, types, test, schema, seed, pipeline, build` và thêm dòng `node scripts/agents/verify.mjs db                  # pgTAP + kiểu DB (cần npm run db:start)`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint` → đạt.
- **AC:** —

## 8. Kiểm thử

| AC | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| 1 · Mọi bảng có migration + RLS | pgTAP | `00_schema`, `01_lessons`, `02_user_data` | 12 bảng tồn tại, RLS bật, có policy; A không đọc/thêm/sửa/xóa dữ liệu B ở 8 bảng; anon không đọc; bài draft ẩn; chỉ service role ghi bài học |
| 2 · Bucket `lessons` công khai, `recordings` riêng tư, `user_id/`, URL ký ≤ 1 giờ | pgTAP + unit + script | `00_schema`, `03_storage`, `recordings.test.ts`, `seed-storage.mjs` | bucket public/private; A không chèn/đọc/xóa object của B, không chèn ngoài thư mục mình; helper kẹp 3600 và từ chối đường dẫn người khác; URL public audio seed trả 200 |
| 3 · Seed 2 bài đầy đủ | script + pgTAP | `seed-sql.mjs --check`, `04_seed`, `seed-storage.mjs` | 2 bài hợp lệ schema, seed.sql khớp; DB có 2 bài published với segments, words, mcq, gaps, dictation, summary; audio tải lên đọc được |
| 4 · Kiểu TS trong repo, CI báo lệch | script + CI | `db-types.mjs --check`, job `db` | Kiểu sinh lại khớp file commit; lệch → thoát 1 |

Kiểm tay (điều phối viên): `npm run db:reset` chạy trọn từ DB trống; sửa tạm một cột trong migration mà không chạy `db:types` → `npm run db:check` báo lệch.

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox: lint, types, test, schema, seed, pipeline, build
```

Ngoài sandbox (điều phối viên): `npm run db:reset && npm run db:check`.

## 10. Không được làm

- Không sửa các file trong bảng "đã có" ở mục 2 (migration, config, bài seed, script TTS) — sai thì báo Chặn.
- Không thêm thư viện ngoài `supabase`, `@supabase/supabase-js` (đã cài). Không dùng `@supabase/ssr`.
- Không viết tay `database.types.ts`.
- Không đổi job `web`, `pipeline` trong CI; không đổi lệnh `dev`, `start`.
- Không thêm UI, route, middleware.

## 11. Câu hỏi còn mở

(không có)
