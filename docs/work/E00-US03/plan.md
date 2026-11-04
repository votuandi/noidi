---
id: E00-US03
status: approved
updated: 2026-11-03
---

# Plan · E00-US03 · Cơ sở dữ liệu, lưu trữ và phân quyền

## 1. Hiểu story

Dựng phần dữ liệu cho toàn bộ app: Supabase chạy local bằng Docker, đủ 12 bảng trong mô hình dữ liệu dưới dạng migration SQL, mỗi bảng có RLS. Hai bucket: `lessons` công khai cho media bài học, `recordings` riêng tư cho giọng người học, chỉ chủ nhân đọc được và chỉ qua URL ký tối đa 1 giờ. Một lệnh (`npm run db:reset`) dựng lại DB local từ đầu và nạp 2 bài mẫu có audio thật (TTS), transcript, bài test. Kiểu TypeScript sinh từ DB được commit; CI có job `db` chạy test RLS (pgTAP) và báo lỗi khi kiểu trong repo lệch với migration.

Sau story này: các story E00-US02 (đăng nhập), E02-US02 (thư viện), E01-US05 (admin), E07-US04 (quyền riêng tư) có bảng, chính sách và dữ liệu mẫu để làm tiếp; E08-US01 chỉ việc đẩy cùng migration lên staging.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `packages/lesson-schema/lesson.schema.json` | JSON Schema gói bài (draft-07); `media.audio` là tên file tương đối (`audio.m4a`) | `lesson_content.payload` lưu đúng tài liệu này; seed phải hợp lệ theo schema |
| `packages/lesson-schema/src/index.ts` | `validateLesson()` (Ajv) + kiểu sinh tự động | Script seed dùng để kiểm tra 2 bài mẫu |
| `packages/lesson-schema/fixtures/valid/standup-delay-b1.json` | Bài hoàn chỉnh duy nhất, timestamp giả | Làm nguồn nội dung cho bài seed 1 (timestamp thay bằng TTS thật) |
| `packages/lesson-schema/scripts/check.mjs` | Sinh kiểu trong bộ nhớ rồi so với file commit | Mẫu cho kiểm tra lệch kiểu DB |
| `scripts/agents/verify.mjs` | Bảng `STEPS` (lint, types, test, schema, pipeline, build), mỗi bước là script node | Thêm bước `db` (cần Docker) |
| `.github/workflows/ci.yml` | Job `web` (lint, kiểu, test, schema, build) và `pipeline` (pytest) | Thêm job `db` |
| `package.json` | Không có gói Supabase nào | Thêm `supabase` (CLI, dev) và `@supabase/supabase-js` |
| `.env.example` | Chưa có biến nào | Thêm biến Supabase |
| `vitest.config.mts` | include `src/**`, `packages/**` | Unit test cho helper URL ký nằm trong `src/lib/` |
| `docs/context/architecture.md` | Ghi "Chưa có: DB" | Cập nhật sau story |
| Máy dev | Docker 20.10.21 chạy được; có ffmpeg 7.1; chưa có Supabase CLI | CLI cài qua npm; cần kiểm Docker cũ có chạy được `supabase start` không |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Làm E00-US02 trước? | Không: E00-US02 phụ thuộc E00-US03; làm E00-US03 trước | Bạn |
| 2 | Audio cho 2 bài seed lấy từ đâu? | TTS có sẵn của Windows (System.Speech) + ffmpeg ra `.m4a`, lấy timestamp từng từ thật từ sự kiện word boundary; commit 2 file nhỏ và script tạo lại. Bài seed có `accent: en-US` | Bạn |
| 3 | Ai đọc được bài học? | `anon` và `authenticated` đọc `lesson`/`lesson_content` có `status = 'published'`; draft/archived chỉ service role. Bucket `lessons` công khai | Bạn |
| 4 | Test RLS và kiểm tra kiểu lệch chạy ở đâu? | pgTAP (`supabase test db`) + job CI `db`: `supabase db start`, chạy test, sinh kiểu rồi so với file commit | Bạn |
| 5 | Thêm trước cột cho story sau (admin, thời hạn bản ghi, phiên bản trong tiến độ)? | Không. Đúng mô hình dữ liệu mục 3 + khóa ngoại tới `auth.users ON DELETE CASCADE`. Story sau tự thêm migration | Bạn |
| 6 | Ai ghi bài học? | Chỉ service role (pipeline, admin sau này qua server). Không có policy ghi cho `anon`/`authenticated` | Suy ra từ kiến trúc (pipeline tải bài bằng khóa service) |
| 7 | Dữ liệu người dùng ai ghi? | Chủ nhân ghi/đọc/sửa/xóa dòng có `user_id = auth.uid()` (trình duyệt ghi thẳng, theo kiến trúc). `vn_error_rule`: ai cũng đọc, chỉ service role ghi | Suy ra từ `03-software-plan.md` mục 1 |
| 8 | Đường dẫn trong bucket? | `lessons/<slug>/v<version>/audio.m4a` (giữ được bản cũ khi archive); `recordings/<user_id>/<tên file>` | Suy ra từ AC + E01-US05 (người học đang học dở xem bản cũ) |
| 9 | Giới hạn URL ký ≤ 1 giờ thực thi ở đâu? | Supabase không giới hạn thời hạn URL ký ở server, nên dùng helper `createRecordingSignedUrl()` trong `src/lib/supabase/` kẹp `expiresIn` ≤ 3600 và kiểm tra đường dẫn bắt đầu bằng `<user_id>/`; có unit test | Suy ra từ tài liệu Supabase Storage |
| 10 | Kiểu enum (cefr, status, type…) | `text` + `check` thay vì enum Postgres, dễ đổi bằng migration | Suy ra (một người vận hành, ít rủi ro migration) |
| 11 | Phiên bản CLI | Gói npm `supabase` ghim phiên bản chính xác; CI dùng `npx supabase` sau `npm ci` để local và CI cùng một bản (sinh kiểu ổn định) | Suy ra |
| 12 | Tạo `profile` khi đăng nhập lần đầu? | Thuộc E00-US02 | Suy ra từ AC E00-US02 |
| 13 | (Review vòng 1) Policy select trên `recordings` cho chủ nhân tự ký URL hạn tùy ý — giới hạn ≤ 1 giờ chỉ ở app | Bỏ policy select/delete cho người dùng, chỉ giữ insert. URL ký ≤ 1 giờ và xóa bản ghi làm ở server bằng khóa secret | Bạn |

## 4. Phạm vi

**Trong phạm vi:**

- `supabase/config.toml` (khởi tạo bằng CLI; `site_url` = `http://localhost:8050`), 2 bucket khai báo trong config.
- Migration tạo 12 bảng: `profile`, `lesson`, `lesson_content`, `lesson_progress`, `test_attempt`, `summary_attempt`, `speech_attempt`, `phoneme_stat`, `vocab_item`, `daily_activity`, `vn_error_rule`, `score_report`; khóa, index cho bộ lọc thư viện (topic, cefr, accent, duration_ms); bật RLS + policy cho từng bảng.
- Migration policy cho `storage.objects`: `lessons` đọc công khai; `recordings` chỉ chủ nhân (thư mục đầu = `auth.uid()`) được thêm, đọc, xóa.
- Seed: 2 bài published (bài 1 dựa trên fixture `standup-delay-b1`, bài 2 "asking to repeat"), `lesson.json` hợp lệ schema + `audio.m4a` TTS; `seed.sql` sinh từ `lesson.json`; vài dòng `vn_error_rule` mẫu không cần.
- Script tạo audio TTS (PowerShell, chỉ Windows, chạy tay khi cần tạo lại).
- Lệnh npm: `db:start`, `db:stop`, `db:reset` (một lệnh dựng lại toàn bộ + seed), `db:types` (sinh kiểu), `db:test` (pgTAP), `db:check` (kiểm tra kiểu lệch + test).
- Kiểu sinh tự động `src/lib/supabase/database.types.ts`; client có kiểu tối thiểu và helper URL ký cho `recordings` + unit test.
- Test pgTAP cho mọi bảng và cho storage policy.
- CI job `db`; bước `db` trong `verify.mjs`.
- `.env.example`: URL + khóa publishable + khóa secret (giá trị giả).
- Cập nhật `README.md` (cách chạy DB local), `docs/context/architecture.md`, `docs/agents/setup.md` nếu cần.

**Ngoài phạm vi:**

- Đăng nhập, client SSR/cookie (`@supabase/ssr`), tạo `profile` khi đăng ký → E00-US02.
- Staging, production, áp migration lên cloud → E08-US01, E08-US02.
- Lệnh pipeline tải bài lên (`lesson publish`) → E01-US05.
- Cột admin, thời hạn giữ bản ghi, phiên bản trong tiến độ, job xóa bản ghi → E01-US05, E07-US04.
- UI: story không có giao diện.
- Nội dung thật cho `vn_error_rule` → story chấm phát âm.

## 5. Giải pháp

Dùng Supabase CLI (gói npm, ghim phiên bản) với cấu trúc chuẩn `supabase/`: `config.toml`, `migrations/`, `tests/` (pgTAP), `seed.sql`, và thư mục dữ liệu seed cho bucket. `npm run db:reset` = `supabase db reset`: xóa DB local, chạy mọi migration, chạy `seed.sql`, tải file seed vào bucket theo `objects_path` trong `config.toml` (cần xác nhận hành vi này với phiên bản CLI ở pha cooking; nếu CLI không tự tải thì thêm bước `supabase seed buckets` vào cùng lệnh npm).

Nội dung bài seed nằm ở `supabase/seed/lessons/<slug>/v1/` (`lesson.json`, `audio.m4a`), khớp đường dẫn trong bucket. Một script node đọc các `lesson.json`, chạy `validateLesson()`, rồi sinh `supabase/seed.sql` (insert `lesson` + `lesson_content`); chế độ `--check` báo lỗi nếu `seed.sql` lệch, chạy trong `npm run check` (không cần Docker). Audio tạo một lần bằng script PowerShell dùng `System.Speech` (ghi WAV + thời điểm từng từ) rồi ffmpeg chuyển sang AAC `.m4a`; điều phối viên chạy script này trước khi giao implement để `cooking.md` tự đủ.

Kiểu DB: `supabase gen types typescript --local` ghi vào `src/lib/supabase/database.types.ts`. `db:check` sinh lại vào bộ nhớ và so (giống `schema:check`). CI job `db`: `npm ci` → `npx supabase db start` → `npx supabase test db` → kiểm tra kiểu lệch.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Seed bằng script node + supabase-js gọi API (thay vì `seed.sql`) | Cần cả stack chạy và khóa service; `seed.sql` chạy sẵn trong `db reset`, nhanh và không cần khóa |
| Enum Postgres cho cefr/status/type | Đổi giá trị enum khó hơn `check`; không có lợi ích thêm ở quy mô này |
| Test RLS bằng Vitest + supabase-js | Bạn chọn pgTAP: nhẹ hơn, không cần auth/storage chạy trong CI |
| Cài CLI bằng `supabase/setup-cli` trong CI | Dễ lệch phiên bản với máy local → kiểu sinh ra khác; dùng chung gói npm |
| Audio tone giả hoặc bạn tự thu | Bạn chọn TTS Windows |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - `profile(user_id pk → auth.users, listen_level, speak_level, goal, daily_minutes, timezone, reminder_time, created_at, updated_at)`
  - `lesson(id uuid pk, slug unique, title, topic, cefr, accent, duration_ms, wpm, media jsonb, source, license, status draft|published|archived, version int, created_at, updated_at)`; index `(status, topic, cefr, accent, duration_ms)`.
  - `lesson_content(lesson_id → lesson, version, payload jsonb, created_at)`, pk `(lesson_id, version)`.
  - `lesson_progress(user_id, lesson_id, step, position_ms, listen_passes, completed_at, updated_at)`, pk `(user_id, lesson_id)`.
  - `test_attempt(id, user_id, lesson_id, type mcq|gap|dictation, answers jsonb, score, created_at)`.
  - `summary_attempt(id, user_id, lesson_id, text, lang vi|en, score, rubric jsonb, feedback jsonb, model, created_at)`.
  - `speech_attempt(id, user_id, lesson_id, segment_id, mode, audio_path, overall, accuracy, fluency, completeness, prosody, words jsonb, raw jsonb, created_at)`; `audio_path` phải bắt đầu bằng `user_id/`.
  - `phoneme_stat(user_id, phoneme, attempts, avg_score, updated_at)`, pk `(user_id, phoneme)`.
  - `vocab_item(id, user_id, term, lesson_id, segment_id, ease, interval_days, due_at, created_at)`.
  - `daily_activity(user_id, date, minutes, sentences_shadowed, lessons_done)`, pk `(user_id, date)`.
  - `vn_error_rule(id, match jsonb, title_vi, explain_vi, tip_vi, drill_segment_ids text[])`.
  - `score_report(id, attempt_id → speech_attempt, user_id, reason, note, created_at)`.
  - Mọi `user_id` → `auth.users(id) on delete cascade`. Kiểu cột cụ thể, `check` và default ghi ở `cooking.md`.
- **Phân quyền:** bảng người dùng: `authenticated` chỉ thao tác dòng của mình (`user_id = (select auth.uid())`); `anon` không có quyền gì. `lesson`, `lesson_content`: đọc khi published. `vn_error_rule`: ai cũng đọc. Ghi bài học và `vn_error_rule`: chỉ service role (bỏ qua RLS).
- **Storage:** bucket `lessons` public; bucket `recordings` private, chỉ policy `insert` cho `authenticated` khi `(storage.foldername(name))[1] = auth.uid()::text`; đọc (URL ký ≤ 1 giờ) và xóa làm ở server bằng khóa secret (quyết định #13).
- **API / server:** không có route mới. `src/lib/supabase/`: `database.types.ts` (sinh), `client.ts` (tạo client có kiểu từ biến môi trường), `recordings.ts` (`recordingPath(userId, fileName)`, `createRecordingSignedUrl(client, path, expiresIn = 3600)` kẹp tối đa 3600).
- **UI:** không có.
- **Dịch vụ ngoài, biến môi trường:** Docker (đã có), Supabase CLI (gói npm). Biến: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (tên cuối cùng chốt theo output `supabase status` của CLI ở pha cooking). Giá trị local lấy từ `supabase status`; không cần khóa cloud.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Mọi bảng trong Mô hình dữ liệu có migration và RLS | Migration tạo 12 bảng, bật RLS, policy theo mục 6 | pgTAP: mỗi bảng có RLS bật; với bảng người dùng, user A không đọc/sửa/xóa được dòng của B, `anon` không đọc được; bài draft không đọc được bằng `anon`; ghi `lesson` bằng `authenticated` bị chặn. Chạy trong CI job `db` |
| Bucket `lessons` công khai; `recordings` riêng tư, đường dẫn `user_id/`, chỉ qua URL ký ≤ 1 giờ | Bucket trong `config.toml` + policy `storage.objects`; helper kẹp `expiresIn` | pgTAP: A không đọc/chèn được object trong thư mục B; A chèn được vào thư mục mình; `anon` không đọc `recordings`. Vitest: helper kẹp 7200 → 3600, từ chối đường dẫn sai tiền tố. Tay: mở URL public của audio seed trả 200, URL `recordings` không ký trả 400/404 |
| Lệnh seed tạo 2 bài đầy đủ (audio, transcript, test) | `npm run db:reset` chạy migration + `seed.sql` + tải audio vào bucket | Script seed `--check` (validateLesson + seed.sql khớp) trong `npm run check`; pgTAP: có đúng 2 bài published, mỗi bài có `lesson_content` với segments và tests; tay: tải được audio từ bucket sau reset |
| Kiểu TS sinh từ DB nằm trong repo, CI báo lỗi nếu lệch | `database.types.ts` commit; `db:check` so kiểu sinh lại | CI job `db`; thử tay: sửa một cột trong migration mà không sinh lại kiểu → `db:check` thất bại |

## 8. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Docker 20.10.21 quá cũ cho Supabase CLI mới | Kiểm `supabase start` ngay đầu pha cooking; không chạy được thì hỏi bạn nâng Docker Desktop hoặc ghim CLI cũ hơn |
| `db reset` không tự tải file seed lên bucket | Kiểm ở pha cooking; nếu không, `db:reset` chạy thêm `supabase seed buckets` |
| Kiểu sinh khác nhau giữa Windows và Linux (CRLF) | So sau khi chuẩn hóa xuống dòng như `schema:check`; cùng phiên bản CLI qua npm |
| Codex sandbox không có Docker/mạng | Codex viết code + chạy bước không cần Docker; điều phối viên chạy `db:reset`, `db:test`, `db:types` ngoài sandbox ở bước xác minh |
| Job CI `db` chậm | Chỉ `supabase db start` (không cả stack); có `timeout-minutes` |
| Audio TTS lớn | AAC mono 64 kbps, mỗi bài ~20–40 giây → < 400 KB |
| Test storage policy cần schema `storage` có trong `db start` | Kiểm ở pha cooking; nếu thiếu, CI chạy `supabase start` với các dịch vụ không cần thiết bị loại (`-x`) |

## 9. Chia bước lớn

1. (Điều phối viên, pha cooking) Cài `supabase` CLI + `@supabase/supabase-js`, `supabase init`, kiểm `supabase start` với Docker hiện có, chốt tên biến và hành vi seed bucket.
2. (Điều phối viên, pha cooking) Viết 2 kịch bản, chạy script TTS → `audio.m4a` + timestamp → 2 `lesson.json` hợp lệ.
3. Migration bảng + RLS; migration storage policy; config bucket.
4. Script sinh/kiểm tra `seed.sql`; lệnh npm `db:*`.
5. Sinh `database.types.ts`; `src/lib/supabase/` client + helper URL ký + unit test.
6. Test pgTAP cho bảng và storage.
7. CI job `db`, bước `db` trong `verify.mjs`, `.env.example`, README, `architecture.md`.

## 10. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: story không có UI
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — Docker có sẵn, CLI cài qua npm, khóa local từ `supabase status`
- [x] Đã ghi phần ngoài phạm vi
- [x] Không còn câu hỏi mở (các điểm cần kiểm với CLI thật đã ghi ở rủi ro + bước 1, có phương án dự phòng)
