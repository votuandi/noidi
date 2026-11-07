# Kiến trúc — bản ngắn cho agent

Đọc file này thay vì đọc cả `docs/plan/03-software-plan.md`. Cập nhật khi một story thay đổi kiến trúc.

## Hiện trạng repo (2026-11-05)

- Một app **Next.js 16.4** (App Router, React 19.3, TypeScript, Tailwind CSS v4 qua `@tailwindcss/turbopack`) ở **thư mục gốc**, mã trong `src/`.
- Landing page: `src/app/page.tsx`, các section trong `src/components/`, nội dung chữ trong `src/content/landing.ts`; trang đăng nhập và khung ứng dụng học đã có, thư viện `/library` và giới thiệu bài `/lesson/[slug]` dùng DAL server-only `src/features/library/`; lọc ở client, nhớ qua URL + `localStorage`.
- Admin CMS khung: `src/app/admin/` (layout + dashboard + lessons), menu khai báo ở `src/features/admin/nav.ts`, DAL `src/features/admin/data.ts` (server-only, `requireAdmin` mỗi hàm); admin đọc mọi `lesson`/`lesson_content` (cả draft, archived) qua policy `is_admin()`. Policy SELECT cộng dồn (OR), nên mọi truy vấn phía người học (thư viện, bài học) phải lọc `status = 'published'` tường minh — không dựa vào RLS, nếu không admin sẽ thấy bài nháp ở trang người học. Server action admin sau này gọi `requireAdmin` đầu hàm.
  Duyệt/xuất bản/gỡ bài DB qua RPC `save_lesson_review`/`publish_lesson`/`archive_lesson` (security definer, kiểm `is_admin()`); checklist theo phiên bản ở `lesson_review`, lịch sử ở `lesson_status_event`; route `/admin/lessons/system/[slug]`.
- Admin tạo/sửa brief, sinh/sửa/duyệt kịch bản và tab **Audio** qua `src/features/admin/pipeline/` gọi CLI Python (`options`, `brief`, `save`, `check --json`, `approve --json`, `voices --json`, `audio`, `voice-preview --json`, `audio-approve --json`); SDK LLM/TTS chỉ import khi sinh. Cờ `NOIDI_ADMIN_PIPELINE=1` mới bật thao tác ghi/chạy. `script --effort --run-id` và `audio --run-id` dùng khóa heartbeat chung với `kind: script|audio`, lịch sử CLI/web trong `content/lessons/<slug>/.pipeline/` (`lock.json`, `runs.jsonl`, không commit); cả hai tab polling khi chạy. Audio chọn giọng từng người nói, nghe thử, chỉnh khoảng nghỉ/tốc độ, nghe kết quả, xem báo cáo và duyệt; file chỉ admin được phát qua route hỗ trợ Range. Chú thích/Bài test/Đưa lên còn nhãn Sắp có.
- `next.config.ts` bật `cacheComponents` và `partialPrefetching`.
- PostHog EU + Sentry qua `instrumentation*.ts`; `src/lib/analytics/` quản lý sự kiện có kiểu, lọc runtime và thời gian học; hướng dẫn tại `docs/context/analytics.md`.
- npm workspaces: `packages/lesson-schema/` (`@noidi/lesson-schema`) — `lesson.schema.json` (draft-07) là nguồn chuẩn; `src/lesson.generated.ts` sinh tự động; `validateLesson()` dùng Ajv.
- `pipeline/`: dự án `uv` (Python 3.12, Typer), lệnh `noidi validate`, đọc thẳng `packages/lesson-schema/lesson.schema.json`; `lesson new | script | check | approve` (cũng qua `noidi lesson`) tạo `brief.yaml` → `script.json` bằng Claude, OpenAI hoặc Gemini (chọn bằng `NOIDI_LLM_PROVIDER`), kèm `script.md` và cổng duyệt `gate_or_exit` cho mọi bước sau kịch bản. Model mặc định: Anthropic `claude-opus-5-5`, OpenAI `gpt-6.1-sol`, Gemini `gemini-3.5-flash`; OpenAI gửi `store=False`. Lệnh `lesson script` có cờ `--provider` / `--model` ưu tiên hơn biến môi trường. Quyết định LLM: `docs/adr/0001-llm-sinh-kich-ban.md`.
  Azure Speech TTS (adapter giả lập khi test) cung cấp PCM 24 kHz mono và word boundary; ffmpeg chuẩn hóa −16 LUFS và mã hóa AAC/M4A. `lesson voices | audio | voice-preview | audio-approve` tạo/duyệt `audio/` sau cổng kịch bản. Các bước sau audio dùng `audio_gate_or_exit`. Commit `audio/audio.m4a`, `audio/transcript.json`; `audio/audio.wav` bị gitignore. Nghe thử cache tại `.pipeline/previews/`.
- `spikes/pronunciation/`: project uv riêng (torch CPU, transformers, Azure SDK, không chạy trong CI), CLI `spike` so Azure Pronunciation Assessment với wav2vec2 local; ngưỡng chốt trong `config.yaml`. Chấm phát âm: Azure, tạm chấp nhận theo `docs/adr/0002-may-cham-phat-am.md`, kiểm chứng bằng giọng thật ở E06-US01.
- Vitest (unit), pytest (pipeline), GitHub Actions CI (`web`: lint, kiểu, test, schema, build; `pipeline`: pytest). Node 24.
- Chưa triển khai: chỉ chạy local. Vercel + Supabase staging ở E08-US01, production ở E08-US02.
- Supabase local (CLI 2.121.0 qua npm, Docker): 12 bảng có RLS trong `supabase/migrations/`, test pgTAP trong `supabase/tests/`, seed 2 bài trong `supabase/seed/`; kiểu DB ở `src/lib/supabase/database.types.ts` (CI job `db` kiểm tra lệch).
- Auth: `@supabase/ssr` chạy ở server, `src/proxy.ts` làm mới phiên và chặn lạc quan khi chưa đăng nhập; quyền admin được kiểm tra tại DAL `src/lib/auth/session.ts` qua bảng `admin_user` + RPC `is_admin()`. Email link/mã 6 số và Google dùng server action/route handler; `/auth/confirm` là trang có nút, chỉ POST (server action) mới gọi `verifyOtp` — GET không được tiêu thụ token vì trình quét link của email công ty mở link trước người dùng; mẫu thư trong `supabase/templates/`. Playwright auth ở `tests/e2e/`, chạy local với Supabase, chưa chạy trong CI.
- **Next.js 16.4 khác dữ liệu huấn luyện của agent.** Trước khi dùng API Next.js (route, cache, metadata, server actions…), đọc hướng dẫn trong `node_modules/next/dist/docs/`.

## Kiến trúc đích

```
Trình duyệt (PWA) ──► Supabase (Postgres + Auth + Storage, bảo vệ bằng RLS)
       │   └──────► Dịch vụ chấm phát âm (token ngắn hạn, sau lớp adapter)
       └──────────► Next.js trên Vercel (route handler: cấp token, chấm tóm tắt bằng LLM, Admin CMS /admin)
CLI pipeline Python (máy local) ──► LLM/TTS ──► gói bài ──► Supabase Storage + DB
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
| `src/lib/` | Supabase client, adapter chấm điểm, tiện ích |
| `packages/lesson-schema/` | JSON Schema gói bài + kiểu TS sinh tự động |
| `pipeline/` | CLI Python sản xuất nội dung |
| `content/lessons/` | Brief, kịch bản và bản đọc cho người duyệt; sinh lại kịch bản đã có cần `--force` |
| `content/lessons/<slug>/audio/` | Audio sản xuất: commit `audio.m4a` + `transcript.json`, bỏ qua `audio.wav`; tạo lại cần `--force` và duyệt lại |
| `supabase/migrations/` | Migration SQL |
| `tests/e2e/` | Playwright |
| `docs/plan/` | Kế hoạch, story · `docs/work/<ID>/` hồ sơ từng story · `docs/adr/` quyết định kỹ thuật |

Cấu trúc này được chốt dần qua E00-US01 và E00-US03; story nào thay đổi thì cập nhật bảng.

## Dữ liệu (tóm tắt)

- Nội dung bài học: `lesson.situation` là tình huống tiếng Việt tùy chọn cho thẻ thư viện; `lesson` + `lesson_content.payload` (JSONB, chỉ đọc, có phiên bản) theo schema `packages/lesson-schema`.
- Dữ liệu người dùng: bảng chuẩn hóa có RLS — `profile`, `lesson_progress`, `test_attempt`, `summary_attempt`, `speech_attempt`, `phoneme_stat`, `vocab_item`, `daily_activity`, `score_report`.
- Bảng tham chiếu: `vn_error_rule`.
- Storage: bucket `lessons` công khai, đường dẫn `<slug>/v<version>/<file>`, `lesson.media` lưu đường dẫn trong bucket; bucket `recordings` riêng tư, đường dẫn `<user_id>/<file>.wav`, người dùng chỉ được tải lên thư mục của mình (không có policy select/delete); đọc qua URL ký ≤ 1 giờ do server tạo bằng `createRecordingSignedUrl()` (`src/lib/supabase/recordings.ts`) với khóa secret; xóa bản ghi cũng làm ở server.
- Điểm số (`test_attempt.score`, điểm trong `speech_attempt`, `phoneme_stat`, `daily_activity`) hiện chủ nhân tự ghi được qua RLS; story chấm điểm (E04, E05) nên chuyển phần ghi điểm sang server/service role nếu cần chống sửa điểm.
- Ghi bài học, `vn_error_rule`: chỉ service role. Dữ liệu người dùng: chủ nhân (`user_id = auth.uid()`); khóa ngoại tới `auth.users` ON DELETE CASCADE.
- Chi tiết cột: `docs/plan/03-software-plan.md` mục 3.

## Âm thanh

- Phát: `HTMLAudioElement`, `playbackRate` + `preservesPitch`; timestamp từng từ từ gói bài.
- Ghi: `AudioWorklet` → WAV 16 kHz mono; `echoCancellation`, `noiseSuppression` bật.
- Chấm: interface `assess(audio, referenceText, locale)` trong `src/lib/scoring/`; token từ `/api/speech-token`.

## Bí mật và môi trường

- Admin dashboard: `NOIDI_ADMIN_POSTHOG_URL`, `NOIDI_ADMIN_SENTRY_URL` (chỉ server, không bí mật; chỉ chấp nhận HTTPS; để trống thì không hiện link).
- Biến công khai: tiền tố `NEXT_PUBLIC_`. Khóa dịch vụ chỉ dùng ở server.
- Mọi biến mới ghi vào `.env.example`. `.env*` khác bị gitignore.
- Supabase: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (công khai), `SUPABASE_SECRET_KEY` (chỉ server/script).
- Telemetry: `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `NEXT_PUBLIC_SENTRY_DSN` (công khai); `NEXT_PUBLIC_APP_RELEASE`, `NEXT_PUBLIC_APP_ENV` do build sinh; `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` chỉ build; `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID`, `POSTHOG_API_HOST` chỉ script dashboard.
- Admin pipeline: `NOIDI_ADMIN_PIPELINE` chỉ bật khi đúng `1`, mặc định tắt; chỉ server đọc. Web không ghi YAML/JSON nội dung, mọi sửa/duyệt đi qua CLI và `requireAdmin`.
- TTS local: `NOIDI_TTS_PROVIDER` mặc định `azure`; `AZURE_SPEECH_KEY` (bí mật) và `AZURE_SPEECH_REGION` (ví dụ `southeastasia`); `NOIDI_TTS_FAKE` chỉ đúng `1` mới hiện/cho dùng nhà cung cấp giả (e2e), mặc định tắt. Không dùng tiền tố `NEXT_PUBLIC_`. Máy local và CI pipeline cần ffmpeg/ffprobe trên PATH; CI bắt buộc chạy test ffmpeg bằng `NOIDI_REQUIRE_FFMPEG=1`.
- Pipeline local: `NOIDI_LLM_PROVIDER` (`anthropic` mặc định, `openai`, `gemini`), `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY` (bí mật, chỉ máy local; cần khóa tương ứng nhà cung cấp), `NOIDI_LLM_MODEL` (khi trống: Anthropic dùng `claude-opus-5-5`, OpenAI dùng `gpt-6.1-sol`, Gemini dùng `gemini-3.5-flash`; khi đổi nhà cung cấp, xóa giá trị model hoặc đặt model phù hợp), `NOIDI_LLM_EFFORT` (mặc định `medium`, nhận `low`/`medium`/`high`/`xhigh`/`max`; Gemini ánh xạ `low` → `LOW`, `medium` → `MEDIUM`, ba mức còn lại → `HIGH`), `NOIDI_CONTENT_DIR` (mặc định `content/lessons`, tương đối tính từ gốc repo; `--root` ưu tiên cao nhất). Cờ `lesson script --provider` / `--model` ưu tiên hơn biến môi trường. CLI đọc `.env.local` ở gốc repo, không ghi đè biến môi trường hiện có. Không dùng tiền tố `NEXT_PUBLIC_` cho khóa LLM.
