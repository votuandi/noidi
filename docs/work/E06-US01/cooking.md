---
id: E06-US01
status: implemented
implementer: story-implementer
updated: 2026-12-19
pr: https://github.com/votuandi/noidi/pull/35
---

# Cooking · E06-US01 · Chấm điểm câu qua lớp adapter

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong `docs/work/E06-US01/implement-report.md`. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Migration SQL: mở rộng `ai_setting` (`speech_provider`, `speech_daily_limit_seconds`), mở rộng `ai_setting_event.kind`, tạo `speech_usage_log` (RLS chỉ select, không cho `noidi_app` insert/update/delete), tạo hàm SQL `admin_speech_stats(p_tz)`, pgTAP test `db/tests/16_speech_scoring.test.sql`, sinh lại `src/lib/db/types.ts`.
- Thư viện `src/lib/scoring/`: interface `PronunciationAdapter` (`assess(audio, referenceText, locale, options?)`), `AzurePronunciationAdapter` (REST API v1 + STS token cache ≤ 9 phút + timeout 8 s), `FakePronunciationAdapter` (chỉ bật khi `NOIDI_SPEECH_FAKE=1`), chuẩn hóa âm vị IPA, parse/encode WAV 16 kHz mono, HMAC speech token TTL ≤ 600 s, kiểm tra & ghi nhận quota theo ngày ở server, client adapter.
- API routes: `POST /api/speech-token`, `POST /api/speech-assess`, `POST /api/dev/spike-recording`.
- Admin: thêm khối **Chấm phát âm** vào `/admin/settings/ai` (`saveSpeechSettingsAction`), thêm 3 thẻ **Chấm phát âm** vào `/admin/dashboard`.
- Trang dev `/dev/scoring` (fail-closed ở production): ghi WAV 16 kHz mono, nghe lại, thử chấm câu (nút **Chấm lại** dùng lại bản ghi khi lỗi/timeout 8 s; vượt hạn mức tạm dừng chấm nhưng vẫn nghe & ghi được), và tab ghi 40 bản `sNN-correct|error.wav` từ `spikes/pronunciation/data/sentences.json`.
- Cập nhật `.env.example` (`NOIDI_SPEECH_FAKE=0`) và `docs/context/architecture.md`.

**Không làm:**
- Không thêm gói npm mới (không cài `microsoft-cognitiveservices-speech-sdk`).
- Không xây giao diện shadowing cho người học (E05-US02/US03), thẻ màu CEFR (E06-US02), mẹo tiếng Việt (E06-US03), báo chấm sai (E06-US04).
- Không tự đổi trạng thái `docs/adr/0002-may-cham-phat-am.md` (chờ người vận hành ghi 40 bản thật và chạy CLI `spike`).

## 2. Chuẩn bị (điều phối viên làm trước)

| Loại | Tên | Phiên bản / giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| env | `NOIDI_SPEECH_FAKE` | `0` | Chỉ đúng `1` mới bật adapter giả `fake` (server-only); thêm vào `.env.example`. `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `AUTH_SECRET` đã có sẵn trong `.env.example`. |

### Sự thật đã kiểm

- `src/lib/analytics/env.ts:22-24`: `isDevToolsEnabled(appEnv, nodeEnv)` trả `true` chỉ khi `appEnv === "preview" || appEnv === "development" || (appEnv === "local" && nodeEnv !== "production")`. Production hoặc thiếu biến môi trường → đóng mặc định.
- `src/features/vocab/lookup-provider.ts`: có sẵn `createInFlightCoordinator(maxConcurrent)` dùng chung như `src/app/api/summary-grade/route.ts:24`.
- `spikes/pronunciation/data/sentences.json`: 20 câu `s01`..`s20` trong mảng `sentences`, mỗi phần tử `{ id, lesson, segment, text, planned_errors: [{ index, word, type, note }] }`.
- `db/tests/` hiện có `00`..`15`; file tiếp theo là `16_speech_scoring.test.sql`.
- Bước cần Docker (`npm run db:reset`, `npm run db:types`, `node scripts/agents/verify.mjs db`): điều phối viên chạy ngoài sandbox ở Pha 3c nếu subagent không chạy được Docker.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261219160000_speech_scoring.sql` | tạo | Mở rộng `ai_setting`, `ai_setting_event`; tạo `speech_usage_log`, `admin_speech_stats` | 1 |
| `db/tests/16_speech_scoring.test.sql` | tạo | pgTAP RLS & `admin_speech_stats` | 1 |
| `src/lib/db/types.ts` | sửa | Cập nhật kiểu DB (sinh bởi `npm run db:types` hoặc cập nhật khớp schema) | 1 |
| `src/lib/scoring/types.ts` | tạo | Interface `PronunciationAdapter`, `AssessmentResult`, `ScoringError`, `SpeechQuota` | 2 |
| `src/lib/scoring/phonemes.ts` + `.test.ts` | tạo | Ánh xạ ARPAbet/SAPI → IPA | 2 |
| `src/lib/scoring/wav.ts` + `.test.ts` | tạo | Parse/validate WAV 16 kHz mono ở server; encode Float32 → WAV 16 kHz mono ở client | 2 |
| `src/lib/scoring/token.ts` + `.test.ts` | tạo | Ký/xác thực speech token HMAC-SHA256 TTL ≤ 600 s | 2 |
| `src/lib/scoring/azure.ts` + `.test.ts` | tạo | `AzurePronunciationAdapter` (STS cache ≤ 9 phút, REST v1, timeout 8 s, chuẩn hóa IPA) | 3 |
| `src/lib/scoring/fake.ts` + `.test.ts` | tạo | `FakePronunciationAdapter` (`NOIDI_SPEECH_FAKE=1`) | 3 |
| `src/lib/scoring/quota.ts` + `.test.ts` | tạo | Đọc cấu hình speech, kiểm tra & ghi `speech_usage_log` theo ngày/múi giờ | 3 |
| `src/lib/scoring/index.ts` | tạo | Factory chọn adapter server + `listAvailableSpeechProviders(env)` | 3 |
| `src/lib/scoring/client.ts` + `.test.ts` | tạo | `createClientScoringAdapter()` gọi `/api/speech-token` + `/api/speech-assess` (timeout 8 s) | 3 |
| `src/app/api/speech-token/route.ts` + `.test.ts` | tạo | Cấp speech token ≤ 10 phút + kiểm quota | 4 |
| `src/app/api/speech-assess/route.ts` + `.test.ts` | tạo | Xác thực token + đo WAV + chặn quota nguyên tử + chấm + ghi usage | 4 |
| `src/app/api/dev/spike-recording/route.ts` + `.test.ts` | tạo | Lưu WAV kiểm chứng vào `spikes/pronunciation/recordings/raw/` (local-only) | 4 |
| `src/features/admin/ai-settings.ts` + `.test.ts` | sửa | Đọc/trả `speechProvider`, `speechDailyLimitSeconds`, `speechProviders` | 5 |
| `src/app/admin/settings/ai/actions.ts` + `.test.ts` | sửa | Thêm `saveSpeechSettingsAction` | 5 |
| `src/features/admin/components/ai-settings-client.tsx` | sửa | Thêm khối **Chấm phát âm** | 5 |
| `src/features/admin/data.ts` | sửa | Thêm `getAdminSpeechStats()` gọi `admin_speech_stats()` | 5 |
| `src/app/admin/dashboard/page.tsx` | sửa | Thêm mục **Chấm phát âm** (3 thẻ) | 5 |
| `src/content/admin.ts` | sửa | Chuỗi tiếng Việt cho Chấm phát âm (settings + dashboard) | 5 |
| `src/features/scoring/recorder.ts` | tạo | Ghi âm WAV 16 kHz mono (`AudioWorklet` + fallback `ScriptProcessorNode`) | 6 |
| `src/app/dev/scoring/page.tsx` & `scoring-dev-client.tsx` | tạo | Trang dev thử chấm câu + ghi 40 bản kiểm chứng | 6 |
| `.env.example` & `docs/context/architecture.md` | sửa | Ghi `NOIDI_SPEECH_FAKE=0` và cập nhật kiến trúc | 6 |

## 4. Dữ liệu

```sql
-- db/migrations/20261219160000_speech_scoring.sql
alter table public.ai_setting
  add column speech_provider text not null default 'azure'
    check (speech_provider in ('azure', 'fake')),
  add column speech_daily_limit_seconds int not null default 300
    check (speech_daily_limit_seconds between 0 and 3600);

alter table public.ai_setting_event
  drop constraint if exists ai_setting_event_kind_check;
alter table public.ai_setting_event
  add constraint ai_setting_event_kind_check
    check (kind in ('summary_model', 'content_default', 'speech_settings'));

create table public.speech_usage_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  usage_date date not null,
  provider text not null check (provider in ('azure', 'fake')),
  audio_seconds numeric(6, 2) not null check (audio_seconds >= 0),
  latency_ms int check (latency_ms is null or latency_ms >= 0),
  status text not null check (status in ('ok', 'timeout', 'upstream_error', 'unavailable', 'invalid_audio')),
  created_at timestamptz not null default now()
);
create index speech_usage_log_user_date_idx on public.speech_usage_log (user_id, usage_date);
create index speech_usage_log_created_idx on public.speech_usage_log (created_at desc);

alter table public.speech_usage_log enable row level security;

create policy speech_usage_log_select on public.speech_usage_log
  for select to noidi_app
  using (user_id = (select auth.uid()) or (select public.is_admin()));

grant select on public.speech_usage_log to noidi_app;

create or replace function public.admin_speech_stats(p_tz text default 'Asia/Ho_Chi_Minh')
returns table (
  seconds_today numeric,
  users_hit_limit_today int,
  p95_latency_ms_7d int,
  total_assessments_7d int
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_limit int;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_today := (now() at time zone coalesce(nullif(trim(p_tz), ''), 'Asia/Ho_Chi_Minh'))::date;
  select coalesce((select s.speech_daily_limit_seconds from public.ai_setting s where s.id = 1), 300) into v_limit;

  return query
  with today_ok as (
    select l.user_id, sum(l.audio_seconds) as user_seconds
    from public.speech_usage_log l
    where l.usage_date = v_today and l.status = 'ok'
    group by l.user_id
  ),
  recent_7d as (
    select l.latency_ms, l.status
    from public.speech_usage_log l
    where l.created_at >= now() - interval '7 days'
  )
  select
    coalesce((select round(sum(user_seconds), 2) from today_ok), 0)::numeric as seconds_today,
    coalesce((select count(*)::int from today_ok where v_limit > 0 and user_seconds >= v_limit), 0) as users_hit_limit_today,
    (select round(percentile_cont(0.95) within group (order by latency_ms))::int from recent_7d where status = 'ok' and latency_ms is not null) as p95_latency_ms_7d,
    coalesce((select count(*)::int from recent_7d where status = 'ok'), 0) as total_assessments_7d;
end;
$$;

revoke all on function public.admin_speech_stats(text) from public;
grant execute on function public.admin_speech_stats(text) to noidi_app;
```

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/speech-token` | POST | Người dùng đã đăng nhập (cùng Origin) | Body rỗng | `200` `{ token, expiresAt, ttlSeconds, provider, usedSeconds, dailyLimitSeconds, remainingSeconds }` (`Cache-Control: no-store`) | `401` chưa đăng nhập; `403` sai Origin; `429` `{ code: 'quota_exceeded', message, usedSeconds, dailyLimitSeconds, remainingSeconds: 0 }`; `503` `{ code: 'unavailable', message }` |
| `/api/speech-assess` | POST | Người dùng đã đăng nhập + header `Authorization: Bearer <token>` (cùng Origin) | `multipart/form-data`: `audio` (Blob WAV 16 kHz mono ≤ 2 MB, ≤ 30 s), `referenceText` (1–500 ký tự), `locale` (mặc định `en-US`) | `200` `{ result: AssessmentResult, quota: SpeechQuota }` (`Cache-Control: no-store`) | `400` audio/text sai (`invalid_audio`/`invalid`); `401` phiên/token hết hạn hoặc sai user; `403` sai Origin; `413` > 2 MB; `429` vượt giới hạn giây/ngày (`quota_exceeded`); `504` quá 8 s (`timeout`); `502`/`503` lỗi dịch vụ (`provider_error`/`unavailable`) |
| `/api/dev/spike-recording` | POST | Dev local (`isDevToolsEnabled && appEnv === 'local' && NODE_ENV !== 'production'`), đã đăng nhập, cùng Origin | `multipart/form-data`: `audio` (WAV 16 kHz mono ≤ 5 MB), `fileName` (`^s(0[1-9]\|1[0-9]\|20)-(correct\|error)\.wav$`) | `200` `{ saved: true, path: 'spikes/pronunciation/recordings/raw/<fileName>', durationMs }` | `404` khi cổng dev đóng; `401`/`403`; `400` tên file/WAV sai; `413` > 5 MB |

## 6. UI spec

### A. Khối Chấm phát âm — `/admin/settings/ai` (trong `AiSettingsClient`)

Đặt sau khối **Chấm tóm tắt**, trước **Lịch sử đổi model chấm**, dùng chung `sectionClass = "rounded-3xl border border-ink/10 bg-white p-5 sm:p-8"`.

```
┌─────────────────────────────────┐
│ Chấm phát âm                    │
│ Nhà cung cấp theo ADR 0002...   │
│ [Nhà cung cấp ▾] [Giới hạn (s)] │
│ [Lưu cài đặt chấm phát âm]      │
└─────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Lưới / khoảng cách | `grid gap-4 sm:grid-cols-2` cho 2 ô nhập; khối cách nhau `gap-6` |
| Màu & chữ | Tiêu đề `font-display text-2xl font-bold text-ink`; mô tả `text-sm text-ink-soft`; input `inputClass` hiện có |
| Component | `Button` (`tone="blue"`, `type="submit"`, `min-h-13`), `StateNotice` (`info`/`error`) |
| Trạng thái | Mặc định: hiện nhà cung cấp đang dùng + số giây/ngày; Pending: `Đang lưu…` + disabled; Saved/Error: `StateNotice`; Khi không có khóa Azure và không bật fake: `StateNotice` hướng dẫn thêm `AZURE_SPEECH_KEY`/`AZURE_SPEECH_REGION` |
| A11y | `<label htmlFor>` rõ ràng cho cả 2 input; `input type="number" min={0} max={3600} step={1}` |
| Chữ tiếng Việt | Tiêu đề: `Chấm phát âm`; Mô tả: `Nhà cung cấp mặc định theo ADR 0002 và giới hạn số giây chấm mỗi người mỗi ngày.`; Nhãn: `Nhà cung cấp chấm phát âm`, `Giới hạn giây chấm / người / ngày`; Gợi ý: `Đặt 0 để tạm dừng chấm toàn hệ thống (người học vẫn nghe và ghi âm được).`; Nút: `Lưu cài đặt chấm phát âm` |

### B. Mục Chấm phát âm — `/admin/dashboard`

Đặt ngay sau mục **Người học** (`ListenPassCount`), cùng cấu trúc `<section>` với `h2.font-display.text-2xl.font-bold.text-ink`.

| Mục | Giá trị |
| --- | --- |
| Lưới | `ul.grid.gap-4.sm:grid-cols-3`, mỗi thẻ `li.rounded-2xl.bg-mist.p-5` |
| Chữ & số | Nhãn `text-sm text-ink-soft`; số `mt-1 font-display text-4xl font-extrabold tabular-nums text-ink` |
| 3 thẻ | 1) `Giây đã chấm hôm nay` (`<N> s`), 2) `Người chạm giới hạn hôm nay` (`<N>`), 3) `Độ trễ p95 chấm phát âm (7 ngày)` (`<N> ms` hoặc `—`) |
| Trạng thái | Loading: `loading` skeleton sẵn có; Error: `StateNotice tone="error"` + nút `Tải lại` |

### C. Trang dev — `/dev/scoring` (`src/app/dev/scoring/page.tsx`)

```
┌─────────────────────────────────┐
│ Thử chấm phát âm (Dev)          │
│ Hạn mức hôm nay: 12 / 30 s [██░]│
│ [Thử chấm câu] [40 bản Spike]   │
│ ─────────────────────────────── │
│ Câu tham chiếu (en-US)          │
│ [Yesterday I fixed the login..] │
│ [● Ghi âm] [▶ Nghe lại] [Chấm]  │
│ ── Khi lỗi/timeout ──           │
│ ⚠ Quá thời gian... [Chấm lại]   │
│ ── Kết quả ──                   │
│ Tổng 84 · Chính xác 86 · ...    │
│ [Yesterday 95] [fixed 48 · Sai] │
│   /f/ 92 · /ɪ/ 88 · /k/ 70 · /s/│
└─────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Container | `mx-auto flex w-full max-w-4xl flex-col gap-6 px-5 py-10 sm:px-8` |
| Màu & chữ | Nền trắng, thẻ `rounded-3xl border border-ink/10 bg-white p-5 sm:p-6`, thẻ phụ `rounded-2xl bg-mist p-4`; điểm tốt `bg-good/10 text-good`, cần chỉnh `bg-warn/10 text-warn`, lỗi `bg-bad/10 text-bad` — **luôn kèm icon `lucide-react` và nhãn chữ** (`Đúng`, `Sai`, `Thiếu`, `Thừa`). Đoạn tiếng Anh gắn `lang="en"`. |
| Component | `Button` (`tone="blue" | "orange" | "outlineInk" | "mist"`), `StateNotice` |
| Trạng thái | (1) Chưa ghi: nút `Nghe lại` & `Chấm điểm` disabled; (2) Đang ghi: nút `Dừng ghi` (`tone="orange"`), chấm đỏ + bộ đếm giây; (3) Đã ghi: bật `Nghe lại` (`<audio>`), `Chấm điểm`, `Ghi lại`; (4) Đang chấm: spinner `Loader2` (`motion-reduce:animate-none`), chữ `Đang chấm phát âm…`; (5) Lỗi mạng/quá 8 s: `StateNotice tone="error"` + nút `Chấm lại` dùng lại đúng `recordedWav` hiện có; (6) Vượt giới hạn ngày: `StateNotice tone="info"` báo tạm dừng chấm, vô hiệu nút `Chấm điểm`, **vẫn bật** `Ghi âm` và `Nghe lại`. |
| Responsive | 375 px: các nút xếp dọc/wrap đủ chạm `min-h-11`–`min-h-13`, lưới điểm 2 cột; 768/1280 px: lưới 5 ô điểm ngang, hàng nút ngang |
| Chuyển động | `useReducedMotion()` tắt nhịp nhấp nháy/xoay; phản hồi nhấn tức thì |
| Tab 40 bản | Hiển thị tiến độ `X / 40 bản đã ghi`, danh sách 20 câu từ `sentences.json` kèm lỗi dự định (`note`), nút chọn bản `Đọc đúng (sNN-correct.wav)` / `Cố tình sai (sNN-error.wav)`, nút `Lưu vào spikes/` (khi local) và `Tải file WAV` |

## 7. Các bước thực hiện

### Bước 1 — Migration DB, pgTAP và kiểu DB

- [x] Xong
- **File:** `db/migrations/20261219160000_speech_scoring.sql` (tạo), `db/tests/16_speech_scoring.test.sql` (tạo), `src/lib/db/types.ts` (sửa).
- **Làm gì:**
  - Tạo migration đúng như mục 4.
  - Tạo `db/tests/16_speech_scoring.test.sql` kiểm: (1) cột mới của `ai_setting` có default `'azure'` và `300`, chặn giá trị ngoài `0..3600`; (2) `noidi_app` user thường SELECT chỉ thấy dòng `speech_usage_log` của chính mình, không thấy của user khác; (3) `noidi_app` user thường và admin đều bị chặn INSERT/UPDATE/DELETE trên `speech_usage_log` (lỗi `42501`); (4) user thường gọi `admin_speech_stats()` bị `42501`; (5) admin gọi `admin_speech_stats('Asia/Ho_Chi_Minh')` trả đúng `seconds_today`, `users_hit_limit_today`, `p95_latency_ms_7d`, `total_assessments_7d`.
  - Cập nhật `src/lib/db/types.ts` khớp bảng `ai_setting` (thêm `speech_provider`, `speech_daily_limit_seconds`), bảng `speech_usage_log`, và hàm `admin_speech_stats` (chạy `npm run db:reset && npm run db:types` nếu Docker chạy sẵn; nếu không, cập nhật tay khớp 100% và ghi rõ trong báo cáo để điều phối viên xác minh bằng `db:check`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → 0 lỗi kiểu.
- **AC:** AC5 (đếm & chặn server), AC6 (admin settings & dashboard).

### Bước 2 — Kiểu chuẩn, chuẩn hóa IPA, parser/encoder WAV và Speech Token

- [x] Xong
- **File:** `src/lib/scoring/types.ts`, `src/lib/scoring/phonemes.ts`, `src/lib/scoring/phonemes.test.ts`, `src/lib/scoring/wav.ts`, `src/lib/scoring/wav.test.ts`, `src/lib/scoring/token.ts`, `src/lib/scoring/token.test.ts` (tất cả tạo mới).
- **Tạo ra:**
  - `types.ts`:
    - `export type SpeechProviderName = "azure" | "fake";`
    - `export type WordErrorType = "none" | "mispronunciation" | "omission" | "insertion";`
    - `export interface PhonemeScore { phoneme: string; score: number | null; }`
    - `export interface WordScore { index: number; word: string; score: number | null; errorType: WordErrorType; startMs: number | null; endMs: number | null; phonemes: PhonemeScore[]; }`
    - `export interface AssessmentResult { provider: SpeechProviderName; referenceText: string; locale: string; overall: number; accuracy: number; fluency: number; completeness: number; prosody: number | null; words: WordScore[]; latencyMs: number; audioSeconds: number; }`
    - `export interface SpeechQuota { usedSeconds: number; dailyLimitSeconds: number; remainingSeconds: number; exceeded: boolean; }`
    - `export interface AssessOptions { signal?: AbortSignal; timeoutMs?: number; }`
    - `export interface PronunciationAdapter { readonly provider: SpeechProviderName; assess(audio: ArrayBuffer | Uint8Array | Blob, referenceText: string, locale?: string, options?: AssessOptions): Promise<AssessmentResult>; }`
    - `export type ScoringErrorCode = "timeout" | "network" | "quota_exceeded" | "unauthorized" | "invalid_audio" | "provider_error" | "unavailable";`
    - `export class ScoringError extends Error { readonly code: ScoringErrorCode; readonly status?: number; readonly quota?: SpeechQuota; }`
  - `phonemes.ts`: `export function normalizePhonemeToIpa(symbol: string): string` — ánh xạ đầy đủ ARPAbet (như `ARPA_TO_IPA` trong `spikes/pronunciation/src/noidi_spike/phones.py`, bỏ số trọng âm `0/1/2`) và SAPI Azure phổ biến (`ax→ə`, `er→ɝ`, `dx→ɾ`, `jh→dʒ`, `ch→tʃ`, `sh→ʃ`, `zh→ʒ`, `th→θ`, `dh→ð`, `ng→ŋ`, `aa→ɑ`, `ae→æ`, `ah→ʌ`, `ao→ɔ`, `aw→aʊ`, `ay→aɪ`, `eh→ɛ`, `ey→eɪ`, `ih→ɪ`, `iy→i`, `ow→oʊ`, `oy→ɔɪ`, `uh→ʊ`, `uw→u`, `r→ɹ`, `g→ɡ`, `y→j`); nếu đã là IPA thì giữ nguyên.
  - `wav.ts`:
    - `export const MAX_ASSESS_WAV_BYTES = 2 * 1024 * 1024;` · `export const MAX_ASSESS_AUDIO_SECONDS = 30;`
    - `export function parseWavInfo(bytes: Uint8Array, opts?: { maxBytes?: number; maxSeconds?: number }): { sampleRate: number; channels: number; bitsPerSample: number; dataBytes: number; durationMs: number; audioSeconds: number }` — kiểm chữ ký `RIFF`/`WAVE`, duyệt chunk tìm `fmt ` và `data` thật, yêu cầu PCM (`audioFormat === 1`), `sampleRate === 16000`, `channels === 1`, `bitsPerSample === 16`, `dataBytes > 0`, `dataBytes <= actualRemainingBytes`, tính `durationMs = Math.round((dataBytes / 32000) * 1000)` và `audioSeconds = Math.round((dataBytes / 32000) * 100) / 100`. Ném `ScoringError("invalid_audio", ...)` khi sai.
    - `export function encodeWav16kMono(samples: Float32Array, inputSampleRate: number): Uint8Array` — resample tuyến tính về 16 000 Hz, clamp `[-1, 1]`, ghi PCM 16-bit LE kèm header WAV 44 byte chuẩn.
  - `token.ts`:
    - `export const MAX_SPEECH_TOKEN_TTL_SECONDS = 600;`
    - `export function signSpeechToken(input: { userId: string; provider: SpeechProviderName; ttlSeconds?: number; nowMs?: number }, secret?: string): { token: string; expiresAt: string; ttlSeconds: number }` — ép `ttlSeconds = Math.min(600, Math.max(10, Math.floor(ttlSeconds ?? 600)))`, ký HMAC-SHA256 dùng `AUTH_SECRET`, trả `<base64url(payload)>.<base64url(sig)>`.
    - `export function verifySpeechToken(token: string, expectedUserId: string, nowMs?: number, secret?: string): { ok: true; userId: string; provider: SpeechProviderName; exp: number } | { ok: false; reason: "invalid" | "expired" | "wrong_user" }` — so chữ ký bằng `timingSafeEqual`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/scoring/phonemes.test.ts src/lib/scoring/wav.test.ts src/lib/scoring/token.test.ts` → mọi test pass.
- **AC:** AC1, AC2, AC3, Trọng tâm review #5.

### Bước 3 — Adapter Azure, Adapter Fake, Quota server và Client Adapter

- [x] Xong
- **File:** `src/lib/scoring/azure.ts`, `src/lib/scoring/azure.test.ts`, `src/lib/scoring/fake.ts`, `src/lib/scoring/fake.test.ts`, `src/lib/scoring/quota.ts`, `src/lib/scoring/quota.test.ts`, `src/lib/scoring/index.ts`, `src/lib/scoring/client.ts`, `src/lib/scoring/client.test.ts` (tất cả tạo mới).
- **Dùng:** Bước 2 (`PronunciationAdapter`, `parseWavInfo`, `normalizePhonemeToIpa`, `ScoringError`).
- **Làm gì:**
  - `azure.ts`: `export const DEFAULT_ASSESS_TIMEOUT_MS = 8000;` · `export function parseAzureAssessmentJson(raw: unknown, referenceText: string, locale: string, meta: { latencyMs: number; audioSeconds: number }): AssessmentResult` (lấy `NBest[0]`, giữ cả `Insertion`/`Omission`/`Mispronunciation`/`None`, chuyển `Offset`/`Duration` 100-ns ticks → `startMs`/`endMs` nguyên ms, gọi `normalizePhonemeToIpa` cho từng âm vị). `export class AzurePronunciationAdapter implements PronunciationAdapter`:
    - Cache STS token trong module (`expiresAt = now + 9 * 60_000`) lấy từ `POST https://<region>.api.cognitive.microsoft.com/sts/v1.0/issueToken` với `Ocp-Apim-Subscription-Key`.
    - Gọi `POST https://<region>.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${encodeURIComponent(locale)}&format=detailed` với chỉ 3 header: `Authorization: Bearer <stsToken>`, `Content-Type: audio/wav; codecs=audio/pcm; samplerate=16000`, `Pronunciation-Assessment: <base64 JSON>` (`ReferenceText`, `GradingSystem: "HundredMark"`, `Granularity: "Phoneme"`, `Dimension: "Comprehensive"`, `EnableMiscue: true`, `PhonemeAlphabet: "IPA"`, `EnableProsodyAssessment: true`). Không gửi cookie, PII hay URL app.
    - Gắn timeout 8 000 ms (`AbortSignal.timeout` kết hợp `options?.signal`). Lỗi timeout → `ScoringError("timeout", ...)`; lỗi mạng → `ScoringError("network", ...)`; lọc sạch chuỗi `apiKey` khỏi mọi thông báo lỗi.
  - `fake.ts`: `export class FakePronunciationAdapter implements PronunciationAdapter` — tách từ theo `referenceText`, sinh điểm xác định (deterministic) cho từng từ & âm vị IPA (nếu `referenceText` chứa `[[error]]` hoặc từ dài có hậu tố `-ed`/`-s` thì chấm 1 từ `mispronunciation` thấp để dễ kiểm thử UI; nếu audio chứa marker/header hợp lệ trả `latencyMs` thật), không gọi mạng.
  - `quota.ts`:
    - `export const DEFAULT_SPEECH_DAILY_LIMIT_SECONDS = 300;`
    - `export function getLocalDateString(tz: string, now?: Date): string` (YYYY-MM-DD theo múi giờ, fallback `Asia/Ho_Chi_Minh`).
    - `export async function getActiveSpeechConfig(env?: Record<string, string | undefined>): Promise<{ provider: SpeechProviderName; dailyLimitSeconds: number }>` (đọc `ai_setting` qua `system()`, fallback `azure` + `300`, hoặc `fake` nếu `NOIDI_SPEECH_FAKE === "1"` và không có khóa Azure).
    - `export async function getUserSpeechQuota(userId: string, timezone: string, dailyLimitSeconds: number): Promise<SpeechQuota>` (truy vấn `coalesce(sum(audio_seconds), 0)` của `speech_usage_log` với `status = 'ok'` trong `usage_date` hôm nay qua `system()`).
    - `export async function recordSpeechUsage(entry: { userId: string; usageDate: string; provider: SpeechProviderName; audioSeconds: number; latencyMs: number | null; status: "ok" | "timeout" | "upstream_error" | "unavailable" | "invalid_audio" }): Promise<void>` (insert qua `system()`).
  - `index.ts`:
    - `export interface AvailableSpeechProvider { name: SpeechProviderName; label: string; isFake: boolean; }`
    - `export function listAvailableSpeechProviders(env?: Record<string, string | undefined>): AvailableSpeechProvider[]` — chỉ trả `azure` khi có cả `AZURE_SPEECH_KEY` và `AZURE_SPEECH_REGION`, chỉ trả `fake` khi `NOIDI_SPEECH_FAKE === "1"`. Không bao giờ trả giá trị khóa.
    - `export function createServerScoringAdapter(provider: SpeechProviderName, env?: Record<string, string | undefined>): PronunciationAdapter`.
  - `client.ts`:
    - `export function createClientScoringAdapter(opts?: { fetchFn?: typeof fetch; timeoutMs?: number }): PronunciationAdapter & { fetchQuota(): Promise<SpeechQuota>; clearToken(): void; getLastQuota(): SpeechQuota | null }` — tự xin & cache token từ `POST /api/speech-token` (làm mới trước khi hết hạn 30 s), gửi `FormData` (`audio`, `referenceText`, `locale`) + `Authorization: Bearer <token>` tới `POST /api/speech-assess` với timeout 8 000 ms; lỗi 429 → `ScoringError("quota_exceeded", ..., { quota })`, timeout → `ScoringError("timeout", ...)`, mạng → `ScoringError("network", ...)`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/scoring/` → mọi test pass.
- **AC:** AC1, AC2, AC3, AC4, AC5, Trọng tâm review #4.

### Bước 4 — API routes (`/api/speech-token`, `/api/speech-assess`, `/api/dev/spike-recording`)

- [x] Xong
- **File:** `src/app/api/speech-token/route.ts` + `.test.ts`, `src/app/api/speech-assess/route.ts` + `.test.ts`, `src/app/api/dev/spike-recording/route.ts` + `.test.ts` (tất cả tạo mới).
- **Dùng:** Bước 2–3, `resolveAppOrigin`, `getCurrentUser`, `withUser`, `createInFlightCoordinator`.
- **Làm gì:**
  - `POST /api/speech-token`: kiểm Origin (`resolveAppOrigin`) → 403; kiểm phiên `getCurrentUser()` → 401; lấy `timezone` từ `profile` (`withUser`); lấy `getActiveSpeechConfig()` & kiểm provider có sẵn trong `listAvailableSpeechProviders()` (không có → 503); lấy `getUserSpeechQuota()`; nếu `quota.exceeded` (`dailyLimitSeconds === 0 || usedSeconds >= dailyLimitSeconds`) → trả `429` `{ code: "quota_exceeded", message: "Bạn đã dùng hết hạn mức chấm phát âm hôm nay. Bạn vẫn có thể nghe và ghi âm bình thường.", ...quota }`; ngược lại ký token TTL `600` s bằng `signSpeechToken()` và trả `200` (`Cache-Control: no-store`).
  - `POST /api/speech-assess`: kiểm Origin → 403; kiểm phiên → 401; đọc header `Authorization: Bearer <token>`, gọi `verifySpeechToken(token, user.id)` → 401 nếu sai/hết hạn; đọc `formData()` (`audio`, `referenceText`, `locale`), kiểm `referenceText` (1–500 ký tự), kiểm kích thước `audio <= MAX_ASSESS_WAV_BYTES` (413), gọi `parseWavInfo(bytes)` (400 nếu sai WAV); chạy trong `coordinator.run(user.id, randomUUID(), ...)` (khóa in-flight 1 lượt/người):
    - Kiểm lại `getActiveSpeechConfig()` và `getUserSpeechQuota()`; nếu `dailyLimitSeconds === 0 || usedSeconds + wav.audioSeconds > dailyLimitSeconds` → trả `429` `{ code: "quota_exceeded", message, quota }`.
    - Gọi `adapter.assess(bytes, referenceText, locale, { timeoutMs: 8000 })`.
    - Ghi `recordSpeechUsage(...)` cho cả thành công (`ok`) và lỗi (`timeout`/`upstream_error`/`unavailable`).
    - Trả `200 { result, quota: updatedQuota }` hoặc mã lỗi tương ứng (`504`/`502`/`503`).
  - `POST /api/dev/spike-recording`: kiểm `const env = getTelemetryEnv(); if (!isDevToolsEnabled(env.appEnv) || env.appEnv !== "local" || process.env.NODE_ENV === "production") return new Response(null, { status: 404 });` (đóng mặc định khi thiếu biến/production); kiểm Origin → 403; kiểm phiên → 401; kiểm `fileName` khớp `/^s(0[1-9]|1[0-9]|20)-(correct|error)\.wav$/`; kiểm WAV qua `parseWavInfo(bytes, { maxBytes: 5 * 1024 * 1024, maxSeconds: 60 })`; ghi vào `path.resolve(process.cwd(), "spikes/pronunciation/recordings/raw", fileName)` sau khi xác nhận `resolved.startsWith(rawDir + path.sep)`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/app/api/speech-token/ src/app/api/speech-assess/ src/app/api/dev/spike-recording/` → mọi test pass.
- **AC:** AC3, AC4, AC5, AC7, Trọng tâm review #1, #3, #5.

### Bước 5 — Admin: Cài đặt Chấm phát âm (`/admin/settings/ai`) và Thống kê Dashboard (`/admin/dashboard`)

- [x] Xong
- **File:** `src/features/admin/ai-settings.ts` + `.test.ts`, `src/app/admin/settings/ai/actions.ts` + `.test.ts`, `src/features/admin/components/ai-settings-client.tsx`, `src/features/admin/data.ts`, `src/app/admin/dashboard/page.tsx`, `src/content/admin.ts` (đều sửa).
- **Skill:** `react-best-practices`: `async-parallel`, `rerender-memo` (tách `SpeechSettingsSection` độc lập trong `ai-settings-client.tsx`).
- **Làm gì:**
  - `ai-settings.ts`: mở rộng `AiSettingsSnapshot` thêm `speechProvider: SpeechProviderName`, `speechDailyLimitSeconds: number`; mở rộng `AiSettingEventRecord.kind` thêm `"speech_settings"`; mở rộng `AiSettingsPageData` thêm `speechProviders: AvailableSpeechProvider[]`; đọc 2 cột mới trong `getAiSettingsPageData()` với fallback `'azure'` & `300`.
  - `actions.ts`: thêm `saveSpeechSettingsAction(_prev, formData)` gọi `requireAdmin("/admin/settings/ai")`, kiểm `speechProvider` có trong `listAvailableSpeechProviders()`, kiểm `speechDailyLimitSeconds` là số nguyên `0..3600`, upsert `ai_setting` và ghi `ai_setting_event` (`kind = 'speech_settings'`, `from_provider`/`to_provider`, `from_model: "${oldLimit}s"`, `to_model: "${newLimit}s"`), `revalidatePath("/admin", "layout")`.
  - `ai-settings-client.tsx`: thêm `SpeechSettingsSection` theo UI spec mục 6A; hiển thị nhãn `Chấm phát âm` cho `kind === "speech_settings"` trong bảng Lịch sử.
  - `data.ts`: thêm `getAdminSpeechStats()` gọi `requireAdmin("/admin/dashboard")` rồi `withUser(user, (db) => db.one("select * from public.admin_speech_stats($1)", ["Asia/Ho_Chi_Minh"]))`.
  - `dashboard/page.tsx`: thêm `<section>` **Chấm phát âm** bọc `<Suspense fallback={loading}>` với 3 thẻ theo UI spec mục 6B.
  - `content/admin.ts`: thêm chuỗi tiếng Việt cho `speechStats` và `aiSettingsPage.speech*`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/admin/ai-settings.test.ts src/app/admin/settings/ai/actions.test.ts` và `node scripts/agents/verify.mjs types` → pass.
- **AC:** AC5, AC6, Trọng tâm review #2.

### Bước 6 — Trang dev `/dev/scoring`, bộ ghi WAV 16 kHz mono và tài liệu

- [x] Xong
- **File:** `src/features/scoring/recorder.ts` (tạo), `src/app/dev/scoring/page.tsx` (tạo), `src/app/dev/scoring/scoring-dev-client.tsx` (tạo), `.env.example` (sửa), `docs/context/architecture.md` (sửa).
- **Skill:** `react-best-practices`: `rerender-functional-setstate`; `apple-design`: phản hồi tức thì khi nhấn ghi/dừng, tôn trọng `useReducedMotion`.
- **Làm gì:**
  - `recorder.ts`: `export function createWavRecorder()` dùng `navigator.mediaDevices.getUserMedia({ audio: VOICE_CONSTRAINTS })`, ưu tiên `AudioWorkletNode` (nạp từ `Blob` URL inline để không cần file static riêng, thu chunk `Float32Array`) và tự fallback sang `ScriptProcessorNode` nếu `audioWorklet` không khả dụng; khi `stop()` ghép samples và gọi `encodeWav16kMono(samples, audioCtx.sampleRate)` trả `{ wavBytes: Uint8Array; blob: Blob; durationMs: number }`; luôn giải phóng track micro & đóng `AudioContext`.
  - `src/app/dev/scoring/page.tsx`: Server Component kiểm `isDevToolsEnabled(env.appEnv)` → `notFound()` nếu đóng; gọi `getCurrentUser()` → `redirect("/login?next=/dev/scoring")` nếu chưa đăng nhập; đọc `spikes/pronunciation/data/sentences.json` ở server (truyền 20 câu xuống client); truyền `canSaveToSpike = env.appEnv === "local" && process.env.NODE_ENV !== "production"`.
  - `scoring-dev-client.tsx`: triển khai đủ 2 tab theo UI spec mục 6C dùng `createClientScoringAdapter()` và `createWavRecorder()`.
  - `.env.example`: thêm `# Chỉ đúng 1 mới bật bộ chấm phát âm giả cho e2e offline.` + `NOIDI_SPEECH_FAKE=0`.
  - `docs/context/architecture.md`: cập nhật ngắn gọn về `src/lib/scoring/`, `/api/speech-token`, `/api/speech-assess`, `speech_usage_log`, `NOIDI_SPEECH_FAKE`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → pass.
- **AC:** AC1, AC4, AC5, AC7, Trọng tâm review #3.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC1: `assess()` trả điểm tổng, 4 thành phần, từ (điểm, sai/thiếu/thừa, ms), âm vị | unit | `src/lib/scoring/azure.test.ts`, `fake.test.ts`, `client.test.ts` | Parse Azure JSON đủ Mispronunciation/Omission/Insertion/Prosody/Offset/Duration |
| AC2: Âm vị chuyển về IPA | unit | `src/lib/scoring/phonemes.test.ts` | Chuyển ARPAbet (`DH`, `TH`, `SH`, `AA1`, `AH0`) & SAPI về IPA; giữ nguyên IPA |
| AC3: Token ≤ 10 phút; khóa không xuống client | unit | `src/lib/scoring/token.test.ts`, `src/app/api/speech-token/route.test.ts` | Ép TTL ≤ 600 s; token hết hạn trả `expired`; response không chứa `AZURE_SPEECH_KEY` |
| AC4: Mất mạng / quá 8 s báo lỗi + nút Chấm lại | unit + UI | `src/lib/scoring/azure.test.ts`, `client.test.ts`, Playwright | Abort/timeout 8 s → `ScoringError("timeout")`; mạng lỗi → `"network"`; UI giữ bản ghi và bấm Chấm lại thành công |
| AC5 & Review #1: Đếm & chặn giới hạn giây ở server, chống vượt/race/sửa DB | unit + pgTAP + UI | `src/app/api/speech-assess/route.test.ts`, `db/tests/16_speech_scoring.test.sql`, Playwright | Vượt hạn mức → 429 không gọi adapter; in-flight lock chặn gọi song song; pgTAP chặn user INSERT/UPDATE/DELETE `speech_usage_log`; UI vẫn nghe & ghi được khi vượt 30 s |
| AC6 & Review #2: Admin settings + dashboard, chặn user thường | unit + pgTAP + UI | `src/app/admin/settings/ai/actions.test.ts`, `db/tests/16_speech_scoring.test.sql`, Playwright | Non-admin bị chặn; lưu provider & giới hạn ghi `ai_setting_event`; `admin_speech_stats` tính đúng giây hôm nay, số người chạm hạn mức, p95 7 ngày |
| AC7 & Review #3: Trang dev ghi 40 bản & fail-closed production | unit | `src/app/api/dev/spike-recording/route.test.ts` | Chấp nhận `s01-correct.wav`; chặn `../evil.wav`, tên sai, WAV hỏng; trả 404 khi `NODE_ENV=production` hoặc `NEXT_PUBLIC_APP_ENV` trống |
| Review #4: Không gửi PII/key ra Azure, không lộ key trong lỗi | unit | `src/lib/scoring/azure.test.ts` | Header gửi Azure chỉ gồm `Authorization`, `Content-Type`, `Pronunciation-Assessment`; lỗi chứa key bị redact |
| Review #5: Chống giả header WAV | unit | `src/lib/scoring/wav.test.ts` | Từ chối non-RIFF, sai 16 kHz/mono, data chunk vượt buffer, > 30 s / > 2 MB |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox
```

Ngoài sandbox (điều phối viên):
```bash
npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db
node scripts/agents/verify.mjs build
```

## 10. Không được làm

- Không cài thêm thư viện npm nào.
- Không truyền `AZURE_SPEECH_KEY` sang client hay đặt tiền tố `NEXT_PUBLIC_`.
- Không cho `noidi_app` quyền `insert`/`update`/`delete` trên `speech_usage_log`.
- Không sửa các migration SQL đã merge trước đó.
- Không sửa `docs/adr/0002-may-cham-phat-am.md` trong PR này.

## 11. Câu hỏi còn mở

*(Không còn câu hỏi mở.)*
