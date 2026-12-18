# Kiến trúc — bản ngắn cho agent

Đọc file này thay vì đọc cả `docs/plan/03-software-plan.md`. Cập nhật khi một story thay đổi kiến trúc.

## Hiện trạng repo (2026-11-07)

- Một app **Next.js 16.4** (App Router, React 19.3, TypeScript, Tailwind CSS v4 qua `@tailwindcss/turbopack`) ở **thư mục gốc**, mã trong `src/`.
- Landing page: `src/app/page.tsx`, các section trong `src/components/`, nội dung chữ trong `src/content/landing.ts`; trang đăng nhập và khung ứng dụng học đã có, thư viện `/library` và giới thiệu bài `/lesson/[slug]` dùng DAL server-only `src/features/library/`; lọc ở client, nhớ qua URL + `localStorage`.
- Admin CMS khung: `src/app/admin/` (layout + dashboard + lessons), menu khai báo ở `src/features/admin/nav.ts`, DAL `src/features/admin/data.ts` (server-only, `requireAdmin` mỗi hàm); admin đọc mọi `lesson`/`lesson_content` (cả draft, archived) qua policy `is_admin()` (truy vấn trong `withUser`). Policy SELECT cộng dồn (OR), nên mọi truy vấn phía người học (thư viện, bài học) phải lọc `status = 'published'` tường minh — không dựa vào RLS, nếu không admin sẽ thấy bài nháp ở trang người học. Server action admin sau này gọi `requireAdmin` đầu hàm.
  Duyệt/xuất bản/gỡ bài DB qua hàm SQL `save_lesson_review`/`publish_lesson`/`archive_lesson` (gọi `select public.…()` trong `withUser`; security definer, kiểm `is_admin()`); checklist theo phiên bản ở `lesson_review`, lịch sử ở `lesson_status_event`; route `/admin/lessons/system/[slug]`.
- Admin tạo/sửa brief, sinh/sửa/duyệt kịch bản và các tab **Audio**, **Chú thích** qua `src/features/admin/pipeline/` gọi CLI Python (`options`, `brief`, `save`, `check --json`, `approve --json`, `voices --json`, `audio`, `voice-preview --json`, `audio-approve --json`, `annotate`, `annotate-save --json`, `annotate-approve --json`); SDK LLM/TTS chỉ import khi sinh. Cờ `NOIDI_ADMIN_PIPELINE=1` mới bật thao tác ghi/chạy. `script --effort --run-id` và `audio --run-id` dùng khóa heartbeat chung với `kind: script|audio|annotate`, lịch sử CLI/web trong `content/lessons/<slug>/.pipeline/` (`lock.json`, `runs.jsonl`, không commit); cả ba tab polling khi chạy. Audio chọn giọng từng người nói, nghe thử, chỉnh khoảng nghỉ/tốc độ, nghe kết quả, xem báo cáo và duyệt; file chỉ admin được phát qua route hỗ trợ Range. Chú thích dùng CMUdict cho IPA Mỹ, trọng âm, dạng yếu/nối âm; LLM dịch câu, nghĩa từ vựng và đoán IPA từ lạ. `annotations.json` giữ sửa tay khi tạo lại, duyệt qua `annotate-approve`; các bước sau dùng `annotate_gate_or_exit`. Preview local trộn bản dịch và dấu ngữ âm khi chú thích còn khớp transcript. Tab **Bài test** (`/admin/lessons/<slug>/tests`) sinh bài test bằng LLM (`lesson tests`, `tests-check --json`, `tests-save`, `tests-report`) vào `content/lessons/<slug>/tests.json` (trắc nghiệm, điền từ, chép chính tả, đề tóm tắt, câu shadowing), kiểm bằng luật (`tests_rules.py`) và giữ sửa tay khi sinh lại. Tab **Đưa lên** đóng gói `lesson.json` (`lesson package`, không lưu vào git) và đưa lên thành phiên bản nháp mới: audio ghi vào kho `lessons/<slug>/v<N>/audio.m4a`, DB qua hàm `ingest_lesson_draft` (chỉ owner, không grant `noidi_app`; CLI `lesson publish --draft` dùng `db/scripts/lesson-publish.mjs`). `lesson.published_version` là phiên bản người học thấy (`coalesce(published_version, version)`), `lesson_content.media` là media theo phiên bản; đưa lại bài đang xuất bản chỉ tạo phiên bản chờ kiểm duyệt, không ghi đè bản người học đang dùng.
- Trình phát chung `src/features/player/`: `LessonPlayer` (tốc độ giữ cao độ, đổi câu, lặp câu/A–B, tua, phím tắt), logic thuần `controls.ts`/`captions.ts`. `PlayerContext` + `usePlayer` chia sẻ vị trí rAF, phụ đề Tắt/Tiếng Anh/Song ngữ, chú thích và phát một khoảng; `Captions` memo từng câu, tô từ và tự cuộn trong khung. `captionScope` tách tùy chọn `listen`/`preview` trong localStorage. Trang `/lesson/[slug]/learn` tiếp tục từ đầu câu đã lưu; `POST /api/progress` kiểm Origin + phiên + RLS, tạo dòng với `step='listen'`, cập nhật vị trí và chỉ điền `content_version` một lần qua `coalesce`; người đang học dở đọc payload theo phiên bản đã ghim, người mới hoặc đã hoàn thành đọc phiên bản hiện hành. Admin `/admin/lessons/[slug]/preview` ưu tiên local, `?source=db` chọn DB, không ghi tiến độ; tab Audio dùng cùng player. Preview có `TranscriptEditor`: sửa chữ/timestamp ±10 ms, không thêm/bớt từ hay đổi biên câu; local lưu qua CLI `transcript-save` (bỏ duyệt audio khi đổi), DB gọi RPC `save_lesson_content` kiểm admin và phiên bản cũ, luôn thêm `lesson_content` mới. Rủi ro: tạo lại audio trong DB phải xử lý media theo phiên bản. `LessonFlow` điều phối thanh 7 bước và 3 lượt nghe, cấu hình phụ đề/lặp câu theo lượt, tách shadowing thành bước riêng. `POST /api/listen-pass` chấm ý chính ở server và lưu từng lượt vào `listen_pass`, chuyển bước trong cùng giao dịch; `POST /api/progress` bắt buộc `pass` và chỉ ghi vị trí cho lượt hiện hành để flush lượt cũ không đè tiến độ mới. Preview đi qua các bước không ghi tiến độ, còn dashboard admin đếm lượt hoàn thành trong 7 ngày.
- Shadowing `src/features/shadowing/`: `ShadowingStep` (kiểm tra micro + danh sách chế độ, khóa shadow đồng thời khi dùng loa) gắn ở bước Shadowing của trang học và xem trước admin; hàm thuần trong `mic-check.ts`; kết quả lưu `sessionStorage`, đổi thiết bị thì kiểm tra lại.
- Bước Từ vựng `src/features/vocab/` hiện khi chưa có tiến độ hoặc `?step=vocab`; audio riêng không ghi tiến độ, Đã biết lưu ở localStorage `noidi.vocab.known.<slug>`. `POST /api/vocab` lưu/bỏ lưu `vocab_item`, unique `(user_id, lesson_id, term)`; admin xem trước không lưu.
- `next.config.ts` bật `cacheComponents` và `partialPrefetching`.
- PostHog EU + Sentry qua `instrumentation*.ts`; `src/lib/analytics/` quản lý sự kiện có kiểu, lọc runtime và thời gian học; hướng dẫn tại `docs/context/analytics.md`.
- npm workspaces: `packages/lesson-schema/` (`@noidi/lesson-schema`) — `lesson.schema.json` (draft-07) là nguồn chuẩn; `src/lesson.generated.ts` sinh tự động; `validateLesson()` dùng Ajv.
- `pipeline/`: dự án `uv` (Python 3.12, Typer), lệnh `noidi validate`, đọc thẳng `packages/lesson-schema/lesson.schema.json`; `lesson new | script | check | approve` (cũng qua `noidi lesson`) tạo `brief.yaml` → `script.json` bằng Claude, OpenAI hoặc Gemini (chọn bằng `NOIDI_LLM_PROVIDER`), kèm `script.md` và cổng duyệt `gate_or_exit` cho mọi bước sau kịch bản. Model mặc định: Anthropic `claude-opus-5-5`, OpenAI `gpt-6.1-sol`, Gemini `gemini-3.5-flash`; OpenAI gửi `store=False`. Lệnh `lesson script` có cờ `--provider` / `--model` ưu tiên hơn biến môi trường. Quyết định LLM: `docs/adr/0001-llm-sinh-kich-ban.md`.
  Azure Speech TTS (adapter giả lập khi test) cung cấp PCM 24 kHz mono và word boundary; ffmpeg chuẩn hóa −16 LUFS và mã hóa AAC/M4A. `lesson voices | audio | voice-preview | audio-approve` tạo/duyệt `audio/` sau cổng kịch bản. Các bước sau audio dùng `audio_gate_or_exit`. Commit `audio/audio.m4a`, `audio/transcript.json`; `audio/audio.wav` bị gitignore. Nghe thử cache tại `.pipeline/previews/`.
- `spikes/pronunciation/`: project uv riêng (torch CPU, transformers, Azure SDK, không chạy trong CI), CLI `spike` so Azure Pronunciation Assessment với wav2vec2 local; ngưỡng chốt trong `config.yaml`. Chấm phát âm: Azure, tạm chấp nhận theo `docs/adr/0002-may-cham-phat-am.md`, kiểm chứng bằng giọng thật ở E06-US01.
- Vitest (unit), pytest (pipeline), GitHub Actions CI (`web`: lint, kiểu, test, schema, build; `pipeline`: pytest). Node 24.
- Staging (E08-US01): preview mỗi PR trên Vercel qua Git integration (không lưu token Vercel trong repo), Neon Postgres 17 staging + kho object S3-compatible (`STORAGE_DRIVER=s3`, Cloudflare R2). Production và quay về bản trước là E08-US02.
- **PostgreSQL 17 tự quản lý** (đã bỏ Supabase ngày 2026-11-07, [ADR 0003](../adr/0003-postgres-tu-quan-ly.md)). Local: `compose.yaml` (Postgres + pgTAP cổng 55432, Mailpit SMTP 55025 / web 55080). Migration SQL trong `db/migrations/` (baseline `20261107150000_baseline.sql`, chạy bằng `npm run db:migrate`), test pgTAP trong `db/tests/` (`npm run db:test`), test tích hợp `*.db.test.ts` (chạy khi `NOIDI_DB_TESTS=1`), seed 2 bài trong `db/seed/` (`npm run db:seed` nạp `db/seed.sql` không xóa schema + đồng bộ media lên kho local/S3); kiểu dòng ở `src/lib/db/types.ts` sinh từ DB (CI job `db` kiểm tra lệch). Timeout kết nối pool và script DB là 10 giây (phù hợp DB serverless như Neon).
- Truy cập DB: `src/lib/db` (server-only, `pg`). `withUser(user, fn)` = transaction với role `noidi_app` + `app.user_id`, RLS áp dụng — dùng cho mọi dữ liệu người học/admin; `system(fn)` = quyền owner, chỉ cho auth, script và việc hệ thống. Không có client DB ở trình duyệt.
- Kho file `src/lib/storage/`: `lessons` công khai qua `/media/lessons/<đường dẫn>` (Range, cache immutable), `recordings` riêng tư qua URL ký HMAC ≤ 1 giờ (`/media/recordings/…`). Hỗ trợ hai driver qua `STORAGE_DRIVER`: `local` (mặc định, thư mục `STORAGE_DIR` = `.storage/`, gitignore) và `s3` (driver thuần Node AWS SigV4 trong `src/lib/storage/s3.mjs`, dùng chung cho app và `db/scripts/`).
- Auth tự viết trong `src/lib/auth/`: link + mã 6 số qua SMTP (`nodemailer`, mẫu thư trong `email.ts`), Google OAuth PKCE (`/auth/callback`), phiên DB (`auth.sessions`, cookie httpOnly `noidi_session` 60 ngày trượt). `src/proxy.ts` chỉ chặn lạc quan theo cookie; DAL `src/lib/auth/session.ts` kiểm phiên thật và quyền admin (`admin_user`). `/auth/confirm` là trang có nút, chỉ POST (server action) mới tiêu token — GET không được tiêu vì trình quét link của email công ty mở link trước người dùng. `resolveAppOrigin` (`src/lib/auth/origin.ts`) ưu tiên `APP_URL`, và khi thiếu `APP_URL` ở `VERCEL_ENV=preview` chỉ chấp nhận `VERCEL_BRANCH_URL` / `VERCEL_URL` (HTTPS, fail-closed ở production). Gửi thư đăng nhập giới hạn cả theo email lẫn theo IP (`src/lib/auth/ip.ts` tách IP từ `x-real-ip` / `x-forwarded-for`, lưu HMAC-SHA256 vào `auth.email_tokens.request_ip_hash`, ngưỡng `AUTH_EMAIL_IP_MAX_PER_HOUR`, mặc định 15/giờ). Playwright auth ở `tests/e2e/`, chạy local với Postgres + Mailpit, chưa chạy trong CI.
- **Next.js 16.4 khác dữ liệu huấn luyện của agent.** Trước khi dùng API Next.js (route, cache, metadata, server actions…), đọc hướng dẫn trong `node_modules/next/dist/docs/`.

## Kiến trúc đích

```
Trình duyệt (PWA) ──► Next.js trên Vercel (server component/action, route handler: đăng nhập, /media, token, chấm tóm tắt, Admin CMS /admin)
       │                  ├──► PostgreSQL (RLS qua withUser; auth.* chỉ owner)
       │                  ├──► Kho object S3-compatible (local: thư mục .storage/)
       │                  └──► SMTP (thư đăng nhập)
       └──────────► Dịch vụ chấm phát âm (token ngắn hạn, sau lớp adapter)
CLI pipeline Python (máy local) ──► LLM/TTS ──► gói bài ──► (Admin local) kho object + DB
Admin CMS chạy local ──► gọi CLI pipeline (chỉ khi cờ môi trường bật; bản deploy ẩn nút chạy)
```

## Cấu trúc thư mục đích

| Đường dẫn | Nội dung |
| --- | --- |
| `src/app/(marketing)/` | Landing page hiện có (chuyển vào route group khi bắt đầu app) |
| `src/app/(app)/` | Ứng dụng học: `today`, `library`, `lesson/[slug]`, `progress`, `settings` |
| `src/app/admin/` | Admin CMS: `/admin` → `/admin/dashboard`; layout chung có menu trái; mỗi tính năng một trang con (`lessons`, `settings/ai`, `error-rules`, `score-reports`, `learners`). Danh sách mục menu khai báo ở một chỗ. Bảng mục menu theo story: `docs/plan/04-epics.md` |
| `src/app/api/` | Route handler: `speech-token`, `summary-grade`… |
| `src/components/ui/` | Component dùng chung (nút, thẻ, dialog…) |
| `src/features/<tên>/` | Code theo tính năng: `player`, `listening`, `tests`, `shadowing`, `scoring`, `progress`, `vocab` |
| `src/lib/` | `db/` (pool, withUser/system, kiểu sinh tự động), `auth/`, `storage/`, adapter chấm điểm, tiện ích |
| `packages/lesson-schema/` | JSON Schema gói bài + kiểu TS sinh tự động |
| `pipeline/` | CLI Python sản xuất nội dung |
| `content/lessons/` | Brief, kịch bản và bản đọc cho người duyệt; sinh lại kịch bản đã có cần `--force` |
| `content/lessons/<slug>/audio/` | Audio sản xuất: commit `audio.m4a` + `transcript.json`, bỏ qua `audio.wav`; tạo lại cần `--force` và duyệt lại |
| `content/lessons/<slug>/annotations.json` | Chú thích, bản dịch, từ vựng có thời gian, dấu sửa tay và duyệt; commit cùng nội dung |
| `content/lessons/<slug>/tests.json` | Bài test (trắc nghiệm, điền từ, chép chính tả, đề tóm tắt, câu shadowing) và dấu sửa tay; commit cùng nội dung |
| `db/` | `migrations/` SQL, `tests/` pgTAP, `scripts/` (migrate, reset, seed, types, test, admin-role, import-supabase), `seed/`, `docker/` (image Postgres + pgTAP) |
| `src/app/media/` | Route phục vụ file kho `lessons` (công khai) và `recordings` (URL ký) |
| `tests/e2e/` | Playwright |
| `docs/plan/` | Kế hoạch, story · `docs/work/<ID>/` hồ sơ từng story · `docs/adr/` quyết định kỹ thuật |

Cấu trúc này được chốt dần qua E00-US01 và E00-US03; story nào thay đổi thì cập nhật bảng.

## Dữ liệu (tóm tắt)

- Nội dung bài học: `lesson.situation` là tình huống tiếng Việt tùy chọn cho thẻ thư viện; `lesson` + `lesson_content.payload` (JSONB, chỉ đọc, có phiên bản) theo schema `packages/lesson-schema`.
- Dữ liệu người dùng: bảng chuẩn hóa có RLS — `profile`, `lesson_progress`, `test_attempt`, `summary_attempt`, `speech_attempt`, `phoneme_stat`, `vocab_item`, `daily_activity`, `score_report`.
- Bảng tham chiếu: `vn_error_rule`.
- Kho file: `lessons` công khai, đường dẫn `<slug>/v<version>/<file>`, `lesson.media` lưu đường dẫn trong kho, URL là `lessonMediaUrl()` → `/media/lessons/…`; `recordings` riêng tư, đường dẫn `<user_id>/<file>.wav`, chỉ server ghi (`putObject`, không ghi đè) sau khi kiểm phiên; đọc qua URL ký ≤ 1 giờ do server tạo bằng `createRecordingSignedUrl()` (`src/lib/storage/recordings.ts`); xóa bản ghi cũng làm ở server.
- Điểm số (`test_attempt.score`, điểm trong `speech_attempt`, `phoneme_stat`, `daily_activity`): mọi ghi đã đi qua server, nhưng RLS vẫn cho chủ nhân ghi các bảng này; story chấm điểm (E04, E05) tính điểm ở server rồi ghi (không nhận điểm từ client), cân nhắc dùng `system()` hoặc thu quyền ghi cột điểm nếu cần chống sửa điểm.
- Ghi bài học, `vn_error_rule`: chỉ owner (`system()`/script). Dữ liệu người dùng: chủ nhân (`user_id = auth.uid()`, `auth.uid()` đọc `app.user_id` do `withUser` đặt); khóa ngoại tới `auth.users` ON DELETE CASCADE.
- Bảng mới trong `public`: bật RLS + policy `to noidi_app` + GRANT tường minh cho `noidi_app` (mặc định không có quyền) + test pgTAP; chạy `npm run db:types` sau migration.
- Chi tiết cột: `docs/plan/03-software-plan.md` mục 3.

## Âm thanh

- Phát: `HTMLAudioElement`, `playbackRate` + `preservesPitch`; timestamp từng từ từ gói bài.
- Ghi: `AudioWorklet` → WAV 16 kHz mono; `echoCancellation`, `noiseSuppression` bật.
- Chấm: interface `assess(audio, referenceText, locale)` trong `src/lib/scoring/`; token từ `/api/speech-token`.

## Bí mật và môi trường

- Admin dashboard: `NOIDI_ADMIN_POSTHOG_URL`, `NOIDI_ADMIN_SENTRY_URL` (chỉ server, không bí mật; chỉ chấp nhận HTTPS; để trống thì không hiện link).
- Biến công khai: tiền tố `NEXT_PUBLIC_`. Khóa dịch vụ chỉ dùng ở server.
- Mọi biến mới ghi vào `.env.example`. `.env*` khác bị gitignore.
- DB và kho file: `DATABASE_URL` (owner, bí mật, chỉ server/script), `DATABASE_POOL_MAX` (tùy chọn), `STORAGE_DRIVER` (`local` mặc định hoặc `s3`), `STORAGE_DIR` (driver local), `S3_ENDPOINT`, `S3_REGION` (mặc định `auto`), `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (bí mật, chỉ dùng khi `STORAGE_DRIVER=s3`, không dùng `NEXT_PUBLIC_`).
- Đăng nhập: `AUTH_SECRET` (≥ 32 ký tự; HMAC mã/link/IP, ký cookie OAuth và URL kho file), `APP_URL` (bắt buộc ở production; để trống ở Vercel Preview để tự dùng `VERCEL_BRANCH_URL`/`VERCEL_URL`), `SMTP_URL`, `EMAIL_FROM`, `AUTH_EMAIL_COOLDOWN_SECONDS` (mặc định 60, local 1), `AUTH_EMAIL_IP_MAX_PER_HOUR` (mặc định 15), `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` (trống = tắt Google; redirect URI `<APP_URL>/auth/callback`).
- Telemetry: `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `NEXT_PUBLIC_SENTRY_DSN` (công khai); `NEXT_PUBLIC_APP_RELEASE`, `NEXT_PUBLIC_APP_ENV` do build sinh; `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` chỉ build; `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID`, `POSTHOG_API_HOST` chỉ script dashboard.
- Admin pipeline: `NOIDI_ADMIN_PIPELINE` chỉ bật khi đúng `1`, mặc định tắt; chỉ server đọc. Web không ghi YAML/JSON nội dung, mọi sửa/duyệt đi qua CLI và `requireAdmin`.
- TTS local: `NOIDI_TTS_PROVIDER` mặc định `azure`; `AZURE_SPEECH_KEY` (bí mật) và `AZURE_SPEECH_REGION` (ví dụ `southeastasia`); `NOIDI_TTS_FAKE` chỉ đúng `1` mới hiện/cho dùng nhà cung cấp giả (e2e), mặc định tắt. Không dùng tiền tố `NEXT_PUBLIC_`. Máy local và CI pipeline cần ffmpeg/ffprobe trên PATH; CI bắt buộc chạy test ffmpeg bằng `NOIDI_REQUIRE_FFMPEG=1`.
- LLM giả local: `NOIDI_LLM_FAKE` chỉ đúng `1` mới hiện/cho dùng nhà cung cấp `fake` cho chú thích (e2e), mặc định `0`; không dùng tiền tố `NEXT_PUBLIC_`.
- Pipeline local: `NOIDI_LLM_PROVIDER` (`anthropic` mặc định, `openai`, `gemini`), `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY` (bí mật, chỉ máy local; cần khóa tương ứng nhà cung cấp), `NOIDI_LLM_MODEL` (khi trống: Anthropic dùng `claude-opus-5-5`, OpenAI dùng `gpt-6.1-sol`, Gemini dùng `gemini-3.5-flash`; khi đổi nhà cung cấp, xóa giá trị model hoặc đặt model phù hợp), `NOIDI_LLM_EFFORT` (mặc định `medium`, nhận `low`/`medium`/`high`/`xhigh`/`max`; Gemini ánh xạ `low` → `LOW`, `medium` → `MEDIUM`, ba mức còn lại → `HIGH`), `NOIDI_CONTENT_DIR` (mặc định `content/lessons`, tương đối tính từ gốc repo; `--root` ưu tiên cao nhất). Cờ `lesson script --provider` / `--model` ưu tiên hơn biến môi trường. CLI đọc `.env.local` ở gốc repo, không ghi đè biến môi trường hiện có. Không dùng tiền tố `NEXT_PUBLIC_` cho khóa LLM.
