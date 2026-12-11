---
id: E03-US05
status: implemented
implementer: antigravity
updated: 2026-12-11
pr: https://github.com/votuandi/noidi/pull/27
---

# Cooking · E03-US05 · Chạm từ để tra và lưu

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Migration DB: thêm cột snapshot vào `vocab_item`; tạo bảng `vocab_lookup_cache`, `vocab_lookup_count`, `vocab_lookup_dedup`, `vocab_lookup_quota` cùng các RPC `security definer`, RLS và pgTAP tests.
- Logic tra từ/cụm theo đúng phiên bản bài ghim: ưu tiên vocab đã duyệt → cache DB → Free Dictionary API + OpenAI Responses (`gpt-4.1-mini`, `store: false`, structured output, dùng `fetch`, không thêm npm package).
- API `POST /api/vocab/lookup` và mở rộng `POST /api/vocab` (giữ tương thích bước Từ vựng, thêm lưu theo chọn từ/cụm trên transcript).
- UI trình phát: chạm từ / chạm giữ chọn cụm (kèm bàn phím `Shift+Arrow`), thẻ tra nghĩa (`WordLookupCard`) tạm dừng audio khi mở, phát tiếp từ đầu câu khi đóng, nghe từ trong bài, lưu vào sổ từ.
- Admin tab **Chú thích**: hiển thị cột/nhãn **"Số lần người học tra"** cho từng từ trong vocab và bảng từ ngoài danh sách được tra nhiều (không phụ thuộc cờ `NOIDI_ADMIN_PIPELINE`, không lưu/hiện danh tính người tra).

**Không làm:**
- Không xây giao diện ôn tập sổ từ (E07-US02), không tạo TTS mới, không lưu lịch sử ai tra từ nào.
- Không sửa hành vi `TranscriptEditor` (admin sửa timestamp) và không ghi DB từ chế độ Preview.
- Không thêm gói npm mới.

## 2. Chuẩn bị (điều phối viên làm trước)

| Loại | Tên | Phiên bản / giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| npm | *(không thêm)* | — | Dùng `fetch` sẵn có của Node 24 |
| env | `NOIDI_LOOKUP_ENABLED` | `0` (chỉ `1` mới bật gọi mạng) | Thêm vào `.env.example`; đóng mặc định |
| env | `NOIDI_LOOKUP_MODEL` | `gpt-4.1-mini` | Thêm vào `.env.example` |
| env | `NOIDI_LOOKUP_FAKE` | `0` (chỉ `1` mới bật provider giả cho e2e offline) | Thêm vào `.env.example`; đóng mặc định |
| env | `OPENAI_API_KEY` | *(đã có sẵn trong `.env.example` và `.env.local`)* | Không đọc/in giá trị bí mật |

### Sự thật đã kiểm

- `src/lib/analytics/catalog.ts:9`: `VOCAB_SOURCES = ["pre_listen", "tap"] as const` đã có sẵn `"tap"` cho sự kiện `vocab_saved`.
- `db/migrations/20261108150000_vocab_item_unique.sql`: `vocab_item` đã có `vocab_item_term_length` (`<= 60`) và `vocab_item_user_lesson_term_key` (`unique (user_id, lesson_id, term)`).
- `src/features/player/data.ts:18`: quy tắc phiên bản ghim của học viên: `progress && progress.completed_at === null && progress.content_version !== null && progress.content_version <= lesson.version ? progress.content_version : lesson.version`.
- `src/features/listening/components/lesson-flow.tsx:55`: `pass2Player` chỉ được truyền ở admin preview (`TranscriptEditor`); ở trang học viên `src/app/(app)/lesson/[slug]/learn/page.tsx:24` không truyền `pass2Player`, nên mọi lượt nghe (1, 2, 3) đều qua `LearnerPlayer`.
- `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md`: `POST` route handlers không cache mặc định; vẫn gắn `Cache-Control: no-store` cho mọi phản hồi có phiên.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `.env.example` | sửa | Thêm `NOIDI_LOOKUP_ENABLED`, `NOIDI_LOOKUP_MODEL`, `NOIDI_LOOKUP_FAKE` | 1 |
| `db/migrations/20261211140000_vocab_lookup.sql` | tạo | Cột snapshot `vocab_item`, bảng cache/count/dedup/quota, RLS, RPC | 1 |
| `db/tests/13_vocab_lookup.test.sql` | tạo | pgTAP: snapshot, RLS, không lưu identity, RPC quyền tối thiểu, dedup, quota | 1 |
| `src/lib/db/types.ts` | sửa | Cập nhật kiểu DB (sinh qua `npm run db:types` sau migration) | 1 |
| `src/features/vocab/lookup.ts` | tạo | Chuẩn hóa từ/cụm, xác thực chọn từ trong transcript, ưu tiên vocab duyệt | 2 |
| `src/features/vocab/lookup.test.ts` | tạo | Unit test chuẩn hóa, biên chọn cụm, ưu tiên nghĩa duyệt, cờ env | 2 |
| `src/features/vocab/lookup-provider.ts` | tạo | Adapter Free Dictionary + OpenAI Responses (`store:false`), timeout, dedup, concurrency | 3 |
| `src/features/vocab/lookup-provider.test.ts` | tạo | Unit test payload/header sạch, fallback cụm AI, timeout, không cache lỗi, env đóng | 3 |
| `src/features/vocab/lookup-data.ts` | tạo | Truy vấn DB cho lookup (version ghim, cache, RPC đếm/quota) và lưu snapshot | 4 |
| `src/features/vocab/save.ts` | sửa | Giữ parser cũ 4 khóa + thêm parser 6 khóa (`segmentId`, `fromWord`, `toWord`) | 4 |
| `src/features/vocab/save.test.ts` | sửa | Thêm test parser biến thể chọn từ và parser body `/api/vocab/lookup` | 4 |
| `src/app/api/vocab/lookup/route.ts` | tạo | Endpoint `POST /api/vocab/lookup` | 5 |
| `src/app/api/vocab/route.ts` | sửa | Hỗ trợ lưu snapshot cho cả pre-listen lẫn chọn từ trên transcript | 5 |
| `src/app/api/vocab/lookup/route.test.ts` | tạo | Test API lookup: 401/403/400/404/429/503/200, chống giả version, dedup, không leak header | 5 |
| `src/app/api/vocab/route.test.ts` | tạo | Test API save: chống giả câu/timestamp/nghĩa, upsert snapshot, tương thích cũ | 5 |
| `src/content/player.ts` | sửa | Chuỗi tiếng Việt cho thẻ tra từ và chọn cụm | 6 |
| `src/features/player/components/player-context.tsx` | sửa | Thêm `playing: boolean`, `pause(): void`, `play(): void` vào `PlayerApi` | 6 |
| `src/features/player/components/lesson-player.tsx` | sửa | Cung cấp `playing`/`pause`/`play`; chặn phím tắt khi focus trong `[data-lookup-dialog]` | 6 |
| `src/features/player/components/captions.tsx` | sửa | Thêm `onSelectRange` / `selectedRange` (tap, long-press hủy khi cuộn, `Shift+Arrow`), giữ nguyên `onWord` | 6 |
| `src/features/vocab/components/word-lookup.tsx` | tạo | Component `WordLookupCard` (tra, loading, nguồn, nghe từ, lưu, đóng tiếp từ đầu câu) | 7 |
| `src/features/player/components/learner-player.tsx` | sửa | Gắn `Captions` có `onSelectRange` + `WordLookupCard` (không đụng `TranscriptEditor`) | 7 |
| `src/features/listening/components/listen-pass-view.tsx` | sửa | Truyền `saveState` và `vocabCards` xuống `LearnerPlayer` (preview chỉ đọc vocab, không ghi DB) | 7 |
| `src/features/listening/components/lesson-flow.tsx` | sửa | Truyền `saveState` và `vocab?.cards` xuống `ListenPassView` | 7 |
| `src/features/vocab/use-vocab-save.ts` | sửa | Thêm `markSaved(term: string, saved: boolean)` để đồng bộ trạng thái lưu từ thẻ tra | 7 |
| `src/content/admin.ts` | sửa | Chuỗi tiếng Việt cho cột/bảng số lần tra ở tab Chú thích | 8 |
| `src/features/admin/lookup-data.ts` | tạo | `getLessonLookupCounts(slug)` qua `requireAdmin` + `withUser` | 8 |
| `src/app/admin/lessons/[slug]/captions/page.tsx` | sửa | Đọc `getLessonLookupCounts(slug)` độc lập cờ pipeline và truyền xuống `AnnotationEditor` | 8 |
| `src/features/admin/components/annotation-editor.tsx` | sửa | Hiển thị cột "Số lần người học tra" cho vocab + bảng từ ngoài danh sách | 8 |
| `tests/e2e/e03-us05-word-lookup.spec.ts` | tạo | E2E Playwright: chạm từ, chọn cụm (pointer + keyboard), lưu + kiểm DB, đóng tiếp từ đầu câu, race A→B, admin tab Chú thích | 9 |
| `scripts/measure-lookup-latency.mjs` | tạo | Script đo 30 mẫu/nhánh (duyệt, cache, cache-miss thật) kiểm ngưỡng p95 < 2000ms | 9 |

## 4. Dữ liệu

Migration `db/migrations/20261211140000_vocab_lookup.sql`:

```sql
-- 1. Snapshot cho vocab_item (nullable cho dữ liệu cũ)
alter table public.vocab_item
  add column content_version integer check (content_version >= 1),
  add column context_text text check (context_text is null or char_length(context_text) <= 500),
  add column start_ms integer check (start_ms is null or start_ms >= 0),
  add column end_ms integer check (end_ms is null or end_ms > start_ms),
  add column ipa text check (ipa is null or char_length(ipa) <= 120),
  add column meaning_vi text check (meaning_vi is null or char_length(meaning_vi) <= 300),
  add column meaning_source text check (meaning_source in ('approved', 'auto_dict', 'auto_ai')),
  add constraint vocab_item_time_pair check ((start_ms is null) = (end_ms is null));

-- 2. Cache nghĩa theo ngữ cảnh câu (không có danh tính người tra)
create table public.vocab_lookup_cache (
  lesson_id uuid not null references public.lesson (id) on delete cascade,
  content_version integer not null check (content_version >= 1),
  segment_id text not null check (segment_id ~ '^s[1-9][0-9]*$'),
  term_key text not null check (char_length(term_key) between 1 and 60),
  ipa text not null default '' check (char_length(ipa) <= 120),
  meaning_vi text not null check (char_length(meaning_vi) between 1 and 300),
  meaning_source text not null check (meaning_source in ('auto_dict', 'auto_ai')),
  provider_model text not null default '' check (char_length(provider_model) <= 80),
  expires_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (lesson_id, content_version, segment_id, term_key)
);

-- 3. Bộ đếm tổng hợp theo bài và từ chuẩn hóa (KHÔNG user_id, IP, timestamp sự kiện)
create table public.vocab_lookup_count (
  lesson_id uuid not null references public.lesson (id) on delete cascade,
  term_key text not null check (char_length(term_key) between 1 and 60),
  display_term text not null check (char_length(display_term) between 1 and 60),
  lookup_count integer not null default 0 check (lookup_count >= 0),
  primary key (lesson_id, term_key)
);

-- 4. Idempotency TTL chống đếm trùng khi retry (KHÔNG user_id, term, câu)
create table public.vocab_lookup_dedup (
  request_hash text primary key check (char_length(request_hash) = 64),
  expires_at timestamptz not null
);
create index vocab_lookup_dedup_expires_idx on public.vocab_lookup_dedup (expires_at);

-- 5. Quota tạm cache-miss theo phút/người (KHÔNG lưu từ hay câu)
create table public.vocab_lookup_quota (
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket timestamptz not null,
  miss_count integer not null default 0 check (miss_count >= 0),
  primary key (user_id, bucket)
);
```

RLS & quyền:
- Bật RLS cho cả 4 bảng mới.
- `vocab_lookup_cache`: `grant select on public.vocab_lookup_cache to noidi_app`; policy select khi `public.lesson_is_published(lesson_id) or public.is_admin()`. Không cấp `insert/update/delete` trực tiếp.
- `vocab_lookup_count`, `vocab_lookup_dedup`, `vocab_lookup_quota`: **không** cấp quyền bảng trực tiếp cho `noidi_app`.
- 4 hàm `security definer` (`set search_path = ''`, `revoke all from public`, `grant execute to noidi_app`):
  1. `public.upsert_vocab_lookup_cache(p_lesson_id uuid, p_content_version integer, p_segment_id text, p_term_key text, p_ipa text, p_meaning_vi text, p_meaning_source text, p_provider_model text, p_ttl_days integer default 30) returns void` — kiểm `auth.uid() is not null`, `lesson` published và `p_content_version <= coalesce(published_version, version)`, `p_meaning_source in ('auto_dict', 'auto_ai')`, upsert vào `vocab_lookup_cache`.
  2. `public.record_vocab_lookup(p_lesson_id uuid, p_term_key text, p_display_term text, p_request_hash text) returns boolean` — kiểm `auth.uid() is not null`, `public.lesson_is_published(p_lesson_id)`, xóa bản ghi `vocab_lookup_dedup` đã hết hạn, `insert ... on conflict do nothing`; chỉ khi chèn mới mới `insert into vocab_lookup_count ... on conflict do update set lookup_count = lookup_count + 1` và trả `true` (retry trả `false`).
  3. `public.consume_vocab_lookup_quota(p_limit integer default 20) returns boolean` — kiểm `auth.uid() is not null`, `p_limit between 1 and 100`, xóa bucket cũ hơn 5 phút của user, nguyên tử tăng `miss_count` của `date_trunc('minute', now())` nếu `< p_limit` (trả `true`), ngược lại `false`.
  4. `public.admin_vocab_lookup_counts(p_slug text) returns table (term_key text, display_term text, lookup_count integer)` — kiểm `public.is_admin()` (lỗi `42501` nếu không), trả danh sách theo `lesson.slug = p_slug` sắp xếp `lookup_count desc, term_key asc`.

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/vocab/lookup` | `POST` | Học viên đã đăng nhập | `{ slug, version, segmentId, fromWord, toWord, requestId }` (≤ 1024 B, đủ 6 khóa) | `200` (`no-store`): `{ term, termKey, ipa, meaningVi, meaningSource: "approved" \| "auto_dict" \| "auto_ai", saved: boolean, wordStartMs, wordEndMs, sentenceStartMs, sentenceEndMs, contextText }` | `401` chưa đăng nhập, `403` sai Origin, `400` body/biên từ sai, `404` bài chưa published / version vượt quyền / segment không tồn tại, `413` body > 1024 B, `429` quá quota hoặc > 2 miss đồng thời, `503` `{ error: "unavailable" \| "lookup_failed" }` |
| `/api/vocab` | `POST` | Học viên đã đăng nhập | Biến thể A (pre-listen, 4 khóa): `{ slug, version, term, saved }`<br>Biến thể B (transcript, 6 khóa): `{ slug, version, segmentId, fromWord, toWord, saved }` | `204` (`no-store`) | `401`, `403`, `400`, `404` (bài/version/từ không hợp lệ hoặc chưa có nghĩa duyệt/cache để lưu), `413`, `500` |

## 6. UI spec

### A. Thẻ tra từ (`WordLookupCard`) — trong `LessonPlayer` trên `/lesson/[slug]/learn`

Wireframe (375 px — đặt ngay dưới/trong khối phụ đề, không che thanh điều khiển audio):

```
┌──────────────────────────────────┐
│ stand up             [Tự động] × │
│ /stænd ʌp/ · AI theo ngữ cảnh    │
│ Đứng lên / họp ngắn đầu ngày     │
│ [▶ Nghe trong bài]   [🔖 Lưu]    │
└──────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Vị trí | Đặt trong `LessonPlayer` ngay phía trên/dưới `Captions` (`role="dialog"`, `aria-modal="false"`, `aria-label="Tra nghĩa từ"`, `data-lookup-dialog="true"`). Không che thanh tua và nút Phát/Dừng. |
| Khoảng cách | Padding `p-4 sm:p-5` (16–20 px), khoảng cách nội bộ `gap-3` (12 px). |
| Màu | Nền thẻ `bg-white`, viền `border border-ink/10`, bóng `shadow-lg`; chữ chính `text-ink`, chữ phụ/IPA `text-ink-soft`; nhãn `Đã duyệt`: `bg-good/15 text-good`, nhãn `Tự động`: `bg-sun/60 text-ink`; nút `Lưu` chưa lưu: `bg-azure text-white hover:bg-azure-deep`, đã lưu: `bg-good/15 text-good`; nút `Nghe trong bài`: `bg-mist text-ink`; lỗi: `text-bad`. |
| Kiểu chữ | Từ/cụm: `font-display text-xl font-bold text-ink` (`lang="en"`); IPA: `font-mono text-sm text-ink-soft`; nghĩa: `text-base leading-relaxed text-ink`; nhãn nguồn: `text-xs font-semibold`. |
| Bo góc | Thẻ `rounded-2xl`, nút `rounded-full min-h-11 px-4` (≥ 44 px), nút đóng `size-11` (`44 × 44 px`). |
| Trạng thái | • **Loading**: hiện từ đang tra + 2 dòng skeleton `animate-pulse motion-reduce:animate-none bg-mist rounded-lg` + nút `Đóng`.<br>• **Có nghĩa**: IPA (nếu có), nghĩa tiếng Việt, nhãn nguồn (`Đã duyệt` / `Tự động` + `AI theo ngữ cảnh` nếu `auto_ai`), nút `Nghe trong bài`, nút `Lưu`/`Đã lưu` (disabled khi đang gửi).<br>• **Lỗi / chưa bật dịch vụ**: icon `CircleAlert` + chuỗi lỗi + nút `Thử lại` + nút `Đóng`.<br>• **Lỗi lưu**: dòng `role="alert" text-sm text-bad` ngay dưới nút `Lưu`.<br>• **Preview**: hiện nghĩa nếu có trong vocab duyệt + ghi chú `"Xem trước — không lưu sổ từ"`, ẩn nút Lưu thật. |
| Responsive | 375 px: 2 nút hành động xếp hàng ngang `flex-wrap gap-2`, nút kéo đủ `min-h-11`; 768 / 1280 px: thẻ rộng tối đa theo khung player (`w-full`). |
| Chuyển động | `motion.div` spring `type: "spring", bounce: 0, duration: 0.25` (opacity + y: 6 → 0); khi `useReducedMotion()` → chỉ cross-fade `duration: 0.15`, `y: 0`. Phản hồi nhấn từ trên `Captions`: `active:scale-95 transition-transform duration-100 motion-reduce:transform-none`. |
| A11y | `Escape` đóng thẻ và trả focus về nút từ đã chọn; `data-lookup-dialog` chặn phím tắt player (`Space/R/S/C/←/→`) khi focus trong thẻ; nút đóng có `aria-label="Đóng thẻ tra từ"`; chọn cụm bằng bàn phím: `Shift+ArrowRight`/`Shift+ArrowLeft` trên từ trong phụ đề + `Enter` để tra. |
| Chữ trên giao diện | `Đã duyệt`, `Tự động`, `AI theo ngữ cảnh`, `Đang tra nghĩa…`, `Nghe trong bài`, `Lưu`, `Đã lưu`, `Đang lưu…`, `Đóng thẻ tra từ`, `Thử lại`, `Chưa tra được nghĩa lúc này.`, `Quá nhiều lượt tra, thử lại sau một phút.`, `Chưa lưu được. Thử lại.`, `Chạm từ để tra nghĩa · giữ lâu hoặc Shift+←/→ để chọn cụm`, `Xem trước — không lưu sổ từ`. |

### B. Admin tab Chú thích (`/admin/lessons/[slug]/captions`)

- Trong mỗi thẻ từ vựng ở `AnnotationEditor`: hiển thị badge/dòng `Số lần người học tra: <N>` (`text-sm font-semibold text-ink-soft tabular-nums`, mặc định `0` nếu chưa có lượt tra).
- Thêm khối `<section>` ngay dưới mục Từ vựng trong `AnnotationEditor`: tiêu đề `font-display text-2xl font-bold text-ink` **"Từ ngoài danh sách được tra nhiều"**, bảng 2 cột (`Từ/cụm` | `Số lần người học tra`), nền `bg-white rounded-2xl border border-ink/10`, trạng thái rỗng: `"Chưa có lượt tra ngoài danh sách từ vựng."`. Hiển thị ngay cả khi `NOIDI_ADMIN_PIPELINE` tắt (read-only).

## 7. Các bước thực hiện

### Bước 1 — Biến môi trường, migration DB và pgTAP tests

- [x] Xong
- **File:** `.env.example` (sửa), `db/migrations/20261211140000_vocab_lookup.sql` (tạo), `db/tests/13_vocab_lookup.test.sql` (tạo), `src/lib/db/types.ts` (sửa/sinh)
- **Tạo ra:** 4 bảng mới + cột snapshot `vocab_item` + 4 RPC `upsert_vocab_lookup_cache`, `record_vocab_lookup`, `consume_vocab_lookup_quota`, `admin_vocab_lookup_counts`.
- **Làm gì:**
  1. Thêm `NOIDI_LOOKUP_ENABLED=0`, `NOIDI_LOOKUP_MODEL=gpt-4.1-mini`, `NOIDI_LOOKUP_FAKE=0` vào `.env.example`.
  2. Viết `db/migrations/20261211140000_vocab_lookup.sql` đúng mục 4 (nhớ `set search_path = ''`, kiểm `auth.uid() is not null`, kiểm `lesson_is_published`, kiểm `is_admin()`).
  3. Viết `db/tests/13_vocab_lookup.test.sql` kiểm: cột snapshot + ràng buộc `vocab_item_time_pair`, `vocab_lookup_count` không có cột `user_id`/`ip`/`created_at`, `noidi_app` không `insert/update/delete` trực tiếp được vào cache/count/dedup/quota, `record_vocab_lookup` dedup cùng `request_hash` không tăng 2 lần, `consume_vocab_lookup_quota(2)` chặn lần thứ 3, `admin_vocab_lookup_counts` từ chối học viên (`42501`) và trả đúng cho admin, RLS `vocab_item` hai user A/B vẫn cô lập.
- **Kiểm tra xong bước:** Điều phối viên chạy `npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db` (trong sandbox: kiểm cú pháp SQL và ghi chú cần chạy DB ngoài sandbox).
- **AC:** AC3, AC5, Trọng tâm review 1 & 5.

### Bước 2 — Logic chuẩn hóa và xác thực chọn từ/cụm

- [x] Xong
- **File:** `src/features/vocab/lookup.ts` (tạo), `src/features/vocab/lookup.test.ts` (tạo)
- **Dùng:** `vocabFromPayload` từ `src/features/vocab/cards.ts`, `segmentsFromPayload` từ `src/features/player/controls.ts`
- **Tạo ra:**
  - `export type MeaningSource = "approved" | "auto_dict" | "auto_ai";`
  - `export type ResolvedSelection = { segmentId: string; fromWord: number; toWord: number; term: string; termKey: string; isPhrase: boolean; wordStartMs: number; wordEndMs: number; sentenceStartMs: number; sentenceEndMs: number; contextText: string; payloadIpa: string | null; approved: { ipa: string; meaningVi: string } | null };`
  - `export function normalizeTermKey(text: string): string`
  - `export function resolveTranscriptSelection(payload: unknown, segmentId: string, fromWord: number, toWord: number): ResolvedSelection | null`
  - `export function lookupNetworkEnabled(env?: NodeJS.ProcessEnv): boolean` (chỉ `env.NOIDI_LOOKUP_ENABLED === "1"` và `Boolean(env.OPENAI_API_KEY?.trim())`)
  - `export function lookupFakeEnabled(env?: NodeJS.ProcessEnv): boolean` (`env.NOIDI_LOOKUP_FAKE === "1"`)
- **Làm gì:**
  - `normalizeTermKey`: chuẩn hóa dấu `’` → `'`, bỏ dấu câu đầu/cuối mỗi token, gộp khoảng trắng, `.toLowerCase()`.
  - `resolveTranscriptSelection`: kiểm `0 <= fromWord <= toWord < segment.words.length`, ghép `term` từ `segment.words[fromWord..toWord]` (cắt dấu câu rìa), từ chối nếu `term.length === 0 || term.length > 60`. Tìm khớp vocab đã duyệt trong cùng `segmentId` theo `normalizeTermKey(card.term) === termKey` (ưu tiên khoảng `startMs` gần nhất). Ghép `payloadIpa` từ trường `ipa` của các từ gốc trong `payload.segments` nếu tất cả từ trong cụm đều có `ipa` khác rỗng.
  - Viết unit test bao phủ: từ đơn, cụm 2–4 từ, cụm vượt 60 ký tự, chỉ số ngoài biên, ưu tiên vocab duyệt, cờ `NOIDI_LOOKUP_ENABLED` thiếu/khác `"1"` đóng mặc định.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/vocab/lookup.test.ts` → đạt 100%.
- **AC:** AC1, AC2, Trọng tâm review 4.

### Bước 3 — Adapter dịch vụ ngoài (Free Dictionary + OpenAI Responses)

- [x] Xong
- **File:** `src/features/vocab/lookup-provider.ts` (tạo), `src/features/vocab/lookup-provider.test.ts` (tạo)
- **Tạo ra:**
  - `export type ProviderLookupResult = { kind: "ok"; ipa: string; meaningVi: string; meaningSource: "auto_dict" | "auto_ai"; providerModel: string } | { kind: "unavailable" } | { kind: "failed" };`
  - `export async function fetchExternalLookup(input: { term: string; contextText: string; payloadIpa: string | null; isPhrase: boolean; fetchImpl?: typeof fetch; env?: NodeJS.ProcessEnv }): Promise<ProviderLookupResult>`
  - `export function createInFlightCoordinator()` — gộp request trùng `cacheKey` (dedup promise) và giới hạn tối đa 2 cache-miss đồng thời mỗi `userId`.
- **Làm gì:**
  - Nếu `lookupFakeEnabled(env)` → trả ngay `{ kind: "ok", ipa: payloadIpa || "/tɛst/", meaningVi: "Nghĩa tự động (mẫu)", meaningSource: isPhrase ? "auto_ai" : "auto_dict", providerModel: "fake" }`.
  - Nếu `!lookupNetworkEnabled(env)` → trả `{ kind: "unavailable" }` (không gọi `fetch`).
  - Tổng timeout cứng `1800ms` (`AbortSignal.timeout`). Từ đơn: gọi `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(term)}` (timeout `700ms`, không gửi cookie/header lạ), lấy `phonetic` đầu tiên + tối đa 3 định nghĩa tiếng Anh. Tiếp gọi `https://api.openai.com/v1/responses` với `model: env.NOIDI_LOOKUP_MODEL?.trim() || "gpt-4.1-mini"`, `store: false`, `text: { format: { type: "json_schema", name: "vocab_lookup", strict: true, schema: { type: "object", additionalProperties: false, required: ["meaning_vi", "ipa"], properties: { meaning_vi: { type: "string" }, ipa: { type: "string" } } } } }`. Headers chỉ có `Authorization` và `Content-Type: application/json`.
  - Ưu tiên `payloadIpa` > `dictPhonetic` > `modelIpa`. Nếu từ đơn có định nghĩa từ điển → `meaningSource: "auto_dict"`; cụm hoặc không có mục từ điển → `meaningSource: "auto_ai"`. Refusal / JSON rỗng / timeout / HTTP lỗi → `{ kind: "failed" }`.
  - Unit test: kiểm tra chính xác URL, headers (không cookie/identity/referer), `store: false`, timeout, refusal, cụm `auto_ai`, từ đơn `auto_dict`, ưu tiên `payloadIpa`, concurrency tối đa 2/user.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/vocab/lookup-provider.test.ts` → đạt 100%.
- **AC:** AC1, AC6, Trọng tâm review 3, 4, 5.

### Bước 4 — Parser body & tầng dữ liệu DB cho lookup/save

- [x] Xong
- **File:** `src/features/vocab/save.ts` (sửa), `src/features/vocab/save.test.ts` (sửa), `src/features/vocab/lookup-data.ts` (tạo)
- **Dùng:** `withUser` (`src/lib/db`), `resolveTranscriptSelection` (`./lookup`), `fetchExternalLookup` (`./lookup-provider`)
- **Tạo ra:**
  - Trong `save.ts`:
    - `export type VocabSaveInput = { kind: "card"; slug: string; version: number; term: string; saved: boolean } | { kind: "selection"; slug: string; version: number; segmentId: string; fromWord: number; toWord: number; saved: boolean };`
    - `export function parseVocabBody(text: string): VocabSaveInput | null`
    - `export type VocabLookupInput = { slug: string; version: number; segmentId: string; fromWord: number; toWord: number; requestId: string };`
    - `export function parseLookupBody(text: string): VocabLookupInput | null` (`requestId`: chuỗi 8–64 ký tự `[a-zA-Z0-9_-]`)
  - Trong `lookup-data.ts`:
    - `export async function resolvePinnedLessonPayload(db: Db, userId: string, slug: string, requestedVersion: number): Promise<{ lessonId: string; version: number; payload: unknown } | null>` — kiểm bài `published`, `requestedVersion <= published`, và khớp phiên bản ghim (cùng quy tắc `src/features/player/data.ts:18`).
    - `export async function executeWordLookup(user: DbUser, input: VocabLookupInput, deps?: ...)` — tách hẳn bước DB đọc ngắn → gọi mạng ngoài transaction → bước DB ghi cache ngắn. Tính `requestHash = sha256(lessonId + ":" + termKey + ":" + requestId)` khi gọi `record_vocab_lookup`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/vocab/save.test.ts` → đạt 100%.
- **AC:** AC1, AC3, AC5, Trọng tâm review 1, 5.

### Bước 5 — API routes `/api/vocab/lookup` và `/api/vocab`

- [x] Xong
- **File:** `src/app/api/vocab/lookup/route.ts` (tạo), `src/app/api/vocab/route.ts` (sửa), `src/app/api/vocab/lookup/route.test.ts` (tạo), `src/app/api/vocab/route.test.ts` (tạo)
- **Skill:** `react-best-practices`: `async-api-routes`
- **Làm gì:**
  - `POST /api/vocab/lookup`: kiểm Origin (`resolveAppOrigin`), `getCurrentUser`, `readLimited(request, 1024)`, `parseLookupBody`, gọi `executeWordLookup`, trả mã trạng thái theo bảng mục 5 kèm `Cache-Control: no-store`.
  - `POST /api/vocab`: cập nhật xử lý `kind: "card"` (giữ tương thích, đồng thời điền snapshot `content_version`, `context_text`, `start_ms`, `end_ms`, `ipa`, `meaning_vi`, `meaning_source = 'approved'` từ payload) và `kind: "selection"` (server tự đọc snapshot từ vocab duyệt hoặc `vocab_lookup_cache`, upsert `on conflict (user_id, lesson_id, term) do update set segment_id = excluded.segment_id, content_version = excluded.content_version, context_text = excluded.context_text, start_ms = excluded.start_ms, end_ms = excluded.end_ms, ipa = excluded.ipa, meaning_vi = excluded.meaning_vi, meaning_source = excluded.meaning_source`; xóa khi `saved: false`).
  - Viết unit/route tests bao phủ mọi mã lỗi và chống giả mạo phiên bản/câu/timestamp.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/app/api/vocab` → đạt 100%.
- **AC:** AC1, AC3, AC5, Trọng tâm review 1, 3, 4, 5.

### Bước 6 — Mở rộng `LessonPlayer`, `PlayerContext`, `Captions` và copy

- [x] Xong
- **File:** `src/content/player.ts` (sửa), `src/features/player/components/player-context.tsx` (sửa), `src/features/player/components/lesson-player.tsx` (sửa), `src/features/player/components/captions.tsx` (sửa)
- **Skill:** `react-best-practices`: `rerender-memo`, `client-event-listeners`
- **Làm gì:**
  - Thêm chuỗi mục 6A vào `playerCopy.lookup` trong `src/content/player.ts`.
  - `player-context.tsx` & `lesson-player.tsx`: thêm `playing: boolean`, `pause: () => void` (dừng audio, hủy `stopAt`), `play: () => void` vào `PlayerApi`. Trong `onKey` của `LessonPlayer`: nếu `target?.closest("[data-lookup-dialog]")` → `return` ngay để không cướp phím tắt khi focus trong thẻ tra.
  - `captions.tsx`: giữ nguyên 100% hành vi khi `onWord` được truyền (dùng cho `TranscriptEditor`). Thêm prop tùy chọn `onSelectRange?: (sel: { segment: number; fromWord: number; toWord: number; anchor: HTMLElement }) => void` và `selectedRange?: { segment: number; fromWord: number; toWord: number } | null`.
    - Khi `onSelectRange` được truyền (và không có `onWord`): mỗi từ là `<button type="button" data-word-index={i} ...>` (`min-h-11` vùng chạm bằng padding dọc/ngang gọn không phá dòng quá mức, highlight `bg-azure/15 ring-2 ring-azure` khi nằm trong `selectedRange`).
    - Nhấn ngắn → gọi `onSelectRange({ segment, fromWord: i, toWord: i, anchor })`.
    - Nhấn giữ (`pointerdown` 350ms; hủy ngay nếu `pointermove` > 10 px để không cướp cuộn mobile) → bật chế độ chọn điểm cuối cùng câu (tô sáng từ gốc), chạm từ thứ 2 cùng câu → gọi `onSelectRange` với `[min, max]` (cắt nếu > 60 ký tự).
    - Bàn phím: khi focus ở nút từ, `Shift+ArrowRight` / `Shift+ArrowLeft` mở rộng/thu hẹp vùng chọn trong câu (chặn `onKey` player), `Enter` xác nhận gọi `onSelectRange`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types lint` → không lỗi.
- **AC:** AC2, AC4, Trọng tâm review 2.

### Bước 7 — `WordLookupCard` và nối vào `LearnerPlayer` / `ListenPassView` / `LessonFlow`

- [x] Xong
- **File:** `src/features/vocab/components/word-lookup.tsx` (tạo), `src/features/vocab/use-vocab-save.ts` (sửa), `src/features/player/components/learner-player.tsx` (sửa), `src/features/listening/components/listen-pass-view.tsx` (sửa), `src/features/listening/components/lesson-flow.tsx` (sửa)
- **Skill:** `react-best-practices`: `rerender-use-ref-transient-values`, `advanced-event-handler-refs`
- **Làm gì:**
  - `use-vocab-save.ts`: thêm `markSaved(term: string, value: boolean)` vào `VocabSaveState` (không đổi hành vi cũ của `VocabStep`).
  - `word-lookup.tsx`:
    - Props: `{ slug: string; version: number | null; mode: "learner" | "preview"; approvedVocab: VocabCard[]; savedTerms: ReadonlySet<string>; onSavedChange: (term: string, saved: boolean) => void; selection: { segment: number; fromWord: number; toWord: number; anchor: HTMLElement } | null; onClose: () => void }`.
    - Khi `selection` đổi sang giá trị mới: gọi `player.pause()` ngay lập tức, tạo `requestId = crypto.randomUUID()`, hủy `AbortController` cũ, tăng `seqRef` để bỏ qua phản hồi trễ/đảo thứ tự.
    - Nếu `mode === "preview"` hoặc `version === null`: chỉ tra trong `approvedVocab` phía client, không gọi `/api/vocab/lookup` và không gọi `/api/vocab`.
    - Nút **Nghe trong bài**: gọi `player.playRange(result.wordStartMs, result.wordEndMs)` (không đổi mốc đầu câu gốc `sentenceStartMs`).
    - Nút **Lưu / Đã lưu**: gọi `POST /api/vocab` với biến thể 6 khóa, cập nhật `onSavedChange`, bắn `track("vocab_saved", { lesson_slug: slug, lesson_version: version, source: "tap" })` khi lưu thành công.
    - Nút **Đóng** hoặc phím `Escape`: hủy fetch đang chạy, gọi `onClose()`, trả focus về `selection.anchor`, rồi gọi `player.seek(sentenceStartMs)` + `player.play()`.
    - Khi unmount / đổi lượt nghe hoặc tắt phụ đề (`captionMode === "off"`): hủy fetch, đóng thẻ, **không** tự phát audio.
  - Nối `Captions` + `WordLookupCard` vào `LearnerPlayer` (khi `children` không được truyền) và truyền `vocabCards` + `saveState` từ `LessonFlow` → `ListenPassView` → `LearnerPlayer` / preview `LessonPlayer` (không đụng `pass2Player` / `TranscriptEditor`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types lint test` → đạt.
- **AC:** AC1, AC2, AC3, AC4, Trọng tâm review 2.

### Bước 8 — Admin tab Chú thích: cột và bảng "Số lần người học tra"

- [x] Xong
- **File:** `src/content/admin.ts` (sửa), `src/features/admin/lookup-data.ts` (tạo), `src/app/admin/lessons/[slug]/captions/page.tsx` (sửa), `src/features/admin/components/annotation-editor.tsx` (sửa)
- **Dùng:** `requireAdmin` (`src/lib/auth/session`), `withUser` (`src/lib/db`), `normalizeTermKey` (`src/features/vocab/lookup`)
- **Làm gì:**
  - `lookup-data.ts`: `export async function getLessonLookupCounts(slug: string): Promise<{ termKey: string; displayTerm: string; lookupCount: number }[]>` gọi `select term_key, display_term, lookup_count from public.admin_vocab_lookup_counts($1)` qua `withUser(admin, ...)`; lỗi DB trả `[]` (không làm hỏng tab Chú thích).
  - `captions/page.tsx`: gọi `getLessonLookupCounts(slug)` song song với `getCaptionsTab(slug)` (không phụ thuộc `data.enabled`), truyền `lookupCounts` xuống `AnnotationEditor`.
  - `annotation-editor.tsx`:
    - Trong mỗi dòng vocab: hiển thị nhãn `Số lần người học tra: <count>` (tra theo `normalizeTermKey(item.term)`).
    - Dưới khối Từ vựng: thêm section **"Từ ngoài danh sách được tra nhiều"** lọc các mục `lookupCounts` chưa có trong `view.vocab`, hiển thị bảng `Từ/cụm` | `Số lần người học tra` (hoặc dòng rỗng `"Chưa có lượt tra ngoài danh sách từ vựng."`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types lint test` → đạt.
- **AC:** AC5.

### Bước 9 — E2E Playwright và đo độ trễ thật dưới 2 giây

- [x] Xong
- **File:** `tests/e2e/e03-us05-word-lookup.spec.ts` (tạo), `scripts/measure-lookup-latency.mjs` (tạo)
- **Làm gì:**
  - Viết E2E Playwright bao phủ:
    1. Lượt 2: chạm từ có trong vocab duyệt → audio tạm dừng, hiện nghĩa duyệt + nhãn `Đã duyệt`; bấm `Đóng` → audio phát tiếp từ đầu câu.
    2. Chạm từ ngoài vocab (với `NOIDI_LOOKUP_FAKE=1`) → hiện IPA + nhãn `Tự động`; bấm `Lưu` → nút chuyển `Đã lưu` + kiểm tra trực tiếp dòng trong `vocab_item` có đủ `context_text`, `start_ms`, `end_ms`, `meaning_source`.
    3. Chọn cụm nhiều từ bằng chuột (long-press / chạm giữ) và bằng bàn phím (`Shift+ArrowRight` + `Enter`).
    4. Race condition: chặn/làm chậm phản hồi từ A, chạm nhanh từ B → phản hồi A không đè B; đóng thẻ khi đang loading → không tự mở/phát lại.
    5. Admin mở `/admin/lessons/<slug>/captions` → thấy cột `Số lần người học tra` cho vocab và bảng từ ngoài danh sách có số đếm > 0, không hiển thị email/userId.
  - Viết `scripts/measure-lookup-latency.mjs`: đo 30 mẫu cho từng nhánh (duyệt, cache hit, cache miss thật khi bật `NOIDI_LOOKUP_ENABLED=1`), in p50/p95/max và kiểm p95 < 2000ms.
- **Kiểm tra xong bước:** Điều phối viên chạy `node scripts/agents/verify.mjs e2e` và đo độ trễ thật khi bật cấu hình.
- **AC:** Tất cả AC + Trọng tâm review.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC1: Từ duyệt ưu tiên; từ khác IPA + nhãn tự động | unit + API + e2e | `lookup.test.ts`, `lookup/route.test.ts`, `e03-us05-word-lookup.spec.ts` | Khớp vocab duyệt thắng cache/provider; từ ngoài vocab hiện `Tự động`; cụm hiện `AI theo ngữ cảnh` |
| AC2: Chạm giữ chọn cụm + bàn phím | unit + e2e | `lookup.test.ts`, `e03-us05-word-lookup.spec.ts` | Chọn cụm cùng câu ≤ 60 ký tự; pointer long-press + `Shift+ArrowRight` + `Enter` |
| AC3: Lưu `vocab_item` kèm câu & khoảng audio | pgTAP + API + e2e | `13_vocab_lookup.test.sql`, `vocab/route.test.ts`, `e03-us05-word-lookup.spec.ts` | Lưu snapshot đầy đủ từ server; upsert không tạo bản sao |
| AC4: Tạm dừng khi tra; đóng phát tiếp từ đầu câu | e2e | `e03-us05-word-lookup.spec.ts` | Đang phát → chạm từ dừng ngay → bấm Đóng / Escape phát tiếp từ `segment.startMs` |
| AC5: Đếm theo từ, không lưu ai; admin xem cả từ ngoài vocab | pgTAP + e2e | `13_vocab_lookup.test.sql`, `e03-us05-word-lookup.spec.ts` | Bảng count không có cột identity; admin tab Chú thích hiện đủ cả 2 bảng |
| AC6: Tra dưới 2 giây | script đo thật | `scripts/measure-lookup-latency.mjs` | 30 mẫu/nhánh, p95 < 2000ms |
| Trọng tâm 1: Client tự giả version/câu/timestamp | pgTAP + API | `13_vocab_lookup.test.sql`, `lookup/route.test.ts`, `vocab/route.test.ts` | Chặn draft/version vượt quyền; bỏ qua dữ liệu giả từ client; RLS A/B cô lập |
| Trọng tâm 2: Race A → B và đóng khi đang tải | e2e | `e03-us05-word-lookup.spec.ts` | Phản hồi A đến sau không ghi đè B và không tự mở/phát |
| Trọng tâm 3: Payload/header gửi ra ngoài sạch | unit | `lookup-provider.test.ts` | Kiểm tra `fetch` chỉ có `Authorization` + `Content-Type`, `store: false`, không cookie/URL/user |
| Trọng tâm 4: Thiếu biến môi trường → cổng đóng | unit + API | `lookup.test.ts`, `lookup-provider.test.ts`, `lookup/route.test.ts` | Thiếu `NOIDI_LOOKUP_ENABLED=1` hoặc `OPENAI_API_KEY` → duyệt/cache vẫn chạy, miss trả 503 |
| Trọng tâm 5: Retry dedup, quota, lỗi provider | pgTAP + API | `13_vocab_lookup.test.sql`, `lookup/route.test.ts` | Cùng `requestId` không tăng count; quá 20 miss/phút trả 429; lỗi provider không ghi cache |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

Ngoài sandbox (điều phối viên):

```bash
npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db
NOIDI_LOOKUP_FAKE=1 npx playwright test tests/e2e/e03-us05-word-lookup.spec.ts
```

## 10. Không được làm

- Không thêm thư viện npm mới.
- Không sửa hành vi `TranscriptEditor` (`onWord` trên `Captions`) và không ghi DB từ Preview.
- Không đọc, in, sao chép hoặc commit `.env*` chứa khóa bí mật.
- Không lưu `user_id`, session, IP hay timestamp sự kiện vào `vocab_lookup_count` hoặc `vocab_lookup_cache`.
- Không giữ transaction DB mở trong khi chờ `fetch` tới Free Dictionary / OpenAI.

## 11. Câu hỏi còn mở

*(Trống — mọi quyết định đã chốt theo `plan.md` đã duyệt.)*
