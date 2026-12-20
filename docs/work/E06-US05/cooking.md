---
id: E06-US05
status: implemented
implementer: antigravity
updated: 2026-12-19
pr: https://github.com/votuandi/noidi/pull/39
---

# Cooking · E06-US05 · Admin: bảng lỗi phát âm của người Việt

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Migration mở rộng `public.vn_error_rule`, tạo `public.vn_error_rule_match_log`, siết RLS (khách/người học chỉ SELECT `status = 'approved'`; admin SELECT/INSERT/UPDATE/DELETE toàn bộ), cập nhật `01_lessons.test.sql`, thêm `18_vn_error_rule.test.sql`.
- Module thuần `src/lib/scoring/error-rules.ts`: schema & validator cho `match` + form luật theo E06-US03, phát hiện trùng điều kiện khớp (`findOverlappingRules`), hàm ánh xạ dùng chung (`matchErrorRules`) cho cả Admin "Thử luật" lẫn E06-US03, và 4 kết quả chấm mẫu.
- File seed 22 luật `db/seed/vn-error-rules.json` + `db/scripts/seed-error-rules.mjs` + lệnh `npm run db:seed:error-rules` (và gọi từ `db/scripts/seed.mjs`).
- Mở rộng `lessons` bucket chấp nhận `.mp3` (`audio/mpeg`), module TTS server `src/lib/tts/error-rule-tts.ts` (Azure Speech REST + Fake TTS khi `NOIDI_TTS_FAKE=1`), route `POST /api/admin/error-rules/tts`.
- DAL `src/features/admin/error-rules.ts`, server actions `src/app/admin/error-rules/actions.ts`, menu trái `src/features/admin/nav.ts`, copy `src/content/admin.ts`.
- UI `/admin/error-rules` (danh sách + lọc/tìm kiếm + số lần khớp 7 ngày, trình soạn thảo + tạo/nghe audio + cảnh báo trùng, bảng Thử luật dùng `matchErrorRules`).

**Không làm:**
- Hiển thị mẹo sửa lỗi trên giao diện người học (E06-US03).
- Ghi `vn_error_rule_match_log` trong luồng chấm phát âm người học (E06-US03).
- Thêm gói npm mới.

## 2. Chuẩn bị (điều phối viên làm trước)

| Loại | Tên | Phiên bản / giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| npm | (không thêm gói mới) | — | Dùng `pg`, `lucide-react`, `motion/react`, Node `fetch` |
| env | `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `NOIDI_TTS_FAKE` | đã có trong `.env.example` | Không thêm biến mới |

### Đã chuẩn bị và sự thật đã kiểm

- `src/lib/storage/objects.test.ts` dòng 29 khẳng định `lessons` bucket **từ chối** `.wav` (`"a/b.wav"`). Do đó chỉ thêm `".mp3": "audio/mpeg"` vào `CONTENT_TYPES` và `".mp3"` vào `ALLOWED.lessons`; cả Azure TTS (`audio-24khz-48kbitrate-mono-mp3`) lẫn Fake TTS đều xuất `.mp3` hợp lệ (Fake TTS dựng khung MPEG-1 Layer 3 128 kbps 44.1 kHz tĩnh hợp lệ ~20 khung).
- `src/features/admin/nav.test.ts` kiểm tra mọi mục trong `adminNav` đều có `src/app${href}/page.tsx` tương ứng.
- Postgres local (Docker) cần chạy cho bước `db:reset`, `db:types`, `db:test`, `db:seed:error-rules`; nếu trong sandbox không có Docker, implementer viết đủ SQL/test và ghi rõ trong báo cáo để điều phối viên chạy lệnh DB ở mục 9.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261219223000_vn_error_rules_admin.sql` | tạo | Mở rộng `vn_error_rule`, tạo `vn_error_rule_match_log`, siết RLS | 1 |
| `db/tests/01_lessons.test.sql` | sửa | Chèn luật `approved` cho test khách đọc `vn_error_rule` | 1 |
| `db/tests/18_vn_error_rule.test.sql` | tạo | Test pgTAP RLS cho `vn_error_rule` và `vn_error_rule_match_log` | 1 |
| `src/lib/db/types.ts` | sửa | Cập nhật kiểu DB (sinh bởi `npm run db:types`) | 1 |
| `src/lib/scoring/error-rules.ts` | tạo | Schema, validator, `findOverlappingRules`, `matchErrorRules`, mẫu thử | 2 |
| `src/lib/scoring/error-rules.test.ts` | tạo | Unit test đầy đủ cho schema, overlap, matcher | 2 |
| `db/seed/vn-error-rules.json` | tạo | Bộ 22 luật lỗi phát âm khởi đầu phủ đủ danh mục E06-US03 | 3 |
| `db/scripts/seed-error-rules.mjs` | tạo | Script nạp idempotent từ `db/seed/vn-error-rules.json` | 3 |
| `db/scripts/seed.mjs` | sửa | Gọi thêm `seedErrorRules()` khi chạy `npm run db:seed` | 3 |
| `package.json` | sửa | Thêm script `db:seed:error-rules` | 3 |
| `src/lib/scoring/error-rules-seed.test.ts` | tạo | Kiểm tra file seed có ≥ 20 luật, không trùng slug, đạt validator | 3 |
| `src/lib/storage/objects.ts` | sửa | Thêm `.mp3` (`audio/mpeg`) vào `CONTENT_TYPES` và `ALLOWED.lessons` | 4 |
| `src/lib/storage/objects.test.ts` | sửa | Thêm test nhận `.mp3` trong `lessons` | 4 |
| `src/lib/tts/error-rule-tts.ts` | tạo | Azure Speech TTS REST + Fake TTS MP3, escape SSML, lưu `lessons` | 4 |
| `src/lib/tts/error-rule-tts.test.ts` | tạo | Unit test SSML escape, fail-closed thiếu env, fake MP3, Azure mock | 4 |
| `src/app/api/admin/error-rules/tts/route.ts` | tạo | Route `POST /api/admin/error-rules/tts` (Origin + admin + TTS) | 4 |
| `src/app/api/admin/error-rules/tts/route.test.ts` | tạo | Test 401/403/400/200 cho route TTS | 4 |
| `src/features/admin/error-rules.ts` | tạo | DAL server-only `requireAdmin()` + `withUser()` cho `vn_error_rule` | 5 |
| `src/app/admin/error-rules/actions.ts` | tạo | Server actions lưu/đổi trạng thái/xóa luật + cảnh báo trùng | 5 |
| `src/app/admin/error-rules/actions.test.ts` | tạo | Unit test validation, phân quyền, overlap warning, đổi trạng thái | 5 |
| `src/features/admin/nav.ts` | sửa | Thêm mục **Lỗi phát âm** (`/admin/error-rules`) | 5 |
| `src/content/admin.ts` | sửa | Thêm `errorRules` và `errorRulesPage` copy tiếng Việt | 5 |
| `src/app/admin/error-rules/page.tsx` | tạo | Server component trang `/admin/error-rules` | 6 |
| `src/features/admin/components/error-rules-client.tsx` | tạo | Bố cục tổng trang: danh sách, lọc, mở editor & tester | 6 |
| `src/features/admin/components/error-rule-editor.tsx` | tạo | Form soạn/sửa luật, cặp từ, 3 câu luyện, tạo & nghe audio | 6 |
| `src/features/admin/components/error-rule-tester.tsx` | tạo | Bảng **Thử luật** (chọn mẫu / dán JSON, dùng `matchErrorRules`) | 6 |
| `docs/context/architecture.md` | sửa | Cập nhật mô tả `/admin/error-rules` và `vn_error_rule` | 7 |

## 4. Dữ liệu

Migration `db/migrations/20261219223000_vn_error_rules_admin.sql`:

```sql
alter table public.vn_error_rule
  add column slug text,
  add column status text not null default 'draft' check (status in ('draft', 'approved')),
  add column minimal_pairs jsonb not null default '[]'::jsonb,
  add column drills jsonb not null default '[]'::jsonb,
  add column priority integer not null default 100 check (priority between 1 and 1000),
  add column approved_by uuid references auth.users (id) on delete set null,
  add column approved_at timestamptz,
  add column updated_by uuid references auth.users (id) on delete set null,
  add column created_at timestamptz not null default now(),
  add column updated_at timestamptz not null default now();

update public.vn_error_rule
set slug = 'rule-' || substr(id::text, 1, 8)
where slug is null;

alter table public.vn_error_rule
  alter column slug set not null,
  add constraint vn_error_rule_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) <= 80),
  add constraint vn_error_rule_slug_unique unique (slug),
  add constraint vn_error_rule_minimal_pairs_array check (jsonb_typeof(minimal_pairs) = 'array'),
  add constraint vn_error_rule_drills_array check (jsonb_typeof(drills) = 'array');

create index vn_error_rule_status_priority_idx on public.vn_error_rule (status, priority, created_at desc);

create trigger vn_error_rule_set_updated_at before update on public.vn_error_rule
  for each row execute function public.set_updated_at();

comment on table public.vn_error_rule is 'Lỗi phát âm đặc trưng của người Việt; người học chỉ đọc luật approved, admin đọc/ghi toàn bộ qua RLS.';

drop policy if exists "vn_error_rule: ai cũng đọc" on public.vn_error_rule;

create policy "vn_error_rule: người học đọc luật đã duyệt" on public.vn_error_rule
  for select to noidi_app
  using (status = 'approved');

create policy "vn_error_rule: admin đọc mọi luật" on public.vn_error_rule
  for select to noidi_app
  using ((select public.is_admin()));

create policy "vn_error_rule: admin thêm" on public.vn_error_rule
  for insert to noidi_app
  with check ((select public.is_admin()));

create policy "vn_error_rule: admin sửa" on public.vn_error_rule
  for update to noidi_app
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "vn_error_rule: admin xóa" on public.vn_error_rule
  for delete to noidi_app
  using ((select public.is_admin()));

grant insert, update, delete on public.vn_error_rule to noidi_app;

create table public.vn_error_rule_match_log (
  id uuid primary key default gen_random_uuid(),
  rule_id uuid not null references public.vn_error_rule (id) on delete cascade,
  matched_at timestamptz not null default now()
);

create index vn_error_rule_match_log_rule_time_idx on public.vn_error_rule_match_log (rule_id, matched_at desc);

comment on table public.vn_error_rule_match_log is 'Log ẩn danh số lần luật lỗi khớp khi người học chấm phát âm; không lưu user_id.';

alter table public.vn_error_rule_match_log enable row level security;

create policy "vn_error_rule_match_log: admin đọc" on public.vn_error_rule_match_log
  for select to noidi_app
  using ((select public.is_admin()));

grant select on public.vn_error_rule_match_log to noidi_app;
```

Kiểu TypeScript cốt lõi (`src/lib/scoring/error-rules.ts`):

```ts
export type MatchPosition = "initial" | "medial" | "final" | "any";
export type MatchErrorType = "missing_sound" | "mispronunciation" | "cluster_reduction" | "word_stress" | "any";
export type ErrorRuleStatus = "draft" | "approved";

export interface ErrorRuleMatch {
  phonemes: string[];          // IPA chuẩn hóa, vd ["s"] hoặc ["*"] cho word_stress
  position: MatchPosition;
  errorType: MatchErrorType;
  maxScore: number;            // mặc định 60 (1..99)
  inCluster?: boolean;
}

export interface ErrorRuleMinimalPair {
  wordA: string;
  ipaA?: string;
  wordB: string;
  ipaB?: string;
  audioPathA: string | null;
  audioPathB: string | null;
}

export interface ErrorRuleDrill {
  id: string;                  // "d1" | "d2" | "d3"
  text: string;
  targetWord?: string;
  audioPath: string | null;
}

export interface VnErrorRuleRecord {
  id: string;
  slug: string;
  status: ErrorRuleStatus;
  priority: number;
  match: ErrorRuleMatch;
  titleVi: string;
  explainVi: string;
  tipVi: string;
  minimalPairs: ErrorRuleMinimalPair[];
  drills: ErrorRuleDrill[];
  matches7d: number;
  approvedAt: string | null;
  approvedByEmail: string | null;
  updatedAt: string;
}
```

## 5. API / hợp đồng

| Route / Action | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/admin/error-rules/tts` | `POST` | Admin UI | `{ slug: string, slot: string, text: string }` | `200 { audioPath: string, audioUrl: string, provider: "azure" \| "fake" }` | `401` chưa đăng nhập, `403` sai Origin / không phải admin, `400` text rỗng hoặc > 250 ký tự / slot sai, `503` thiếu cấu hình TTS, `502` lỗi Azure |
| `saveErrorRuleAction` | Server Action | Admin UI | `ErrorRuleSavePayload` | `{ ok: true, rule: VnErrorRuleRecord, overlaps: RuleOverlapWarning[] }` hoặc `{ ok: false, message, fieldErrors? }` | Không phải admin → `requireAdmin` redirect/chặn |
| `setErrorRuleStatusAction` | Server Action | Admin UI | `{ id: string, status: "draft" \| "approved" }` | `{ ok: true, rule: VnErrorRuleRecord }` hoặc `{ ok: false, message }` | Duyệt khi thiếu audio 3 câu luyện → `{ ok: false, message }` |
| `deleteErrorRuleAction` | Server Action | Admin UI | `{ id: string }` | `{ ok: true, id: string }` hoặc `{ ok: false, message }` | Không tìm thấy → `{ ok: false, message }` |

## 6. UI spec

### Trang Quản trị Lỗi phát âm — route `/admin/error-rules`

Layout cha: `src/app/admin/layout.tsx` (có menu trái với mục mới **Lỗi phát âm**). Bọc trong `AdminPage` (`src/features/admin/components/admin-page.tsx`).

Wireframe (375 px — xếp dọc):
```
┌─────────────────────────────────┐
│ Quản trị / Lỗi phát âm          │
│ Lỗi phát âm                     │
│ [ + Tạo luật mới ] [ Thử luật ] │
│ [Tất cả] [Nháp] [Đã duyệt]      │
│ [ Tìm tên lỗi, âm vị...       ] │
│ ┌─────────────────────────────┐ │
│ │ Thiếu âm cuối /s/  [Đã duyệt]│ │
│ │ /s/ · Cuối từ · Thiếu âm    │ │
│ │ 7 ngày: 0 lượt      [Sửa]   │ │
│ └─────────────────────────────┘ │
│ (Khi bấm Sửa / Tạo mới → mở     │
│  panel Soạn luật ở phía trên    │
│  hoặc full-width bên dưới)      │
└─────────────────────────────────┘
```

Wireframe (1280 px):
```
┌────────────────────────────────────────────────────────────────┐
│ Quản trị / Lỗi phát âm                                         │
│ Lỗi phát âm                          [ Thử luật ] [+ Tạo luật] │
│ [Tất cả (22)] [Đã duyệt (22)] [Nháp (0)]   [ Tìm tên, âm vị ]  │
├──────────────────────────────┬─────────────────────────────────┤
│ Danh sách luật (cột trái)    │ Trình soạn thảo / Bảng Thử luật │
│ • Thiếu âm cuối /s/  [Duyệt] │ (cột phải sticky hoặc chuyển    │
│ • Thiếu âm cuối /z/  [Duyệt] │  tab: Soạn luật | Thử luật)     │
│ ...                          │                                 │
└──────────────────────────────┴─────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Lưới / container | Trong `AdminPage` (`flex flex-col gap-6`); ở `xl` (1280 px) chia 2 cột `grid grid-cols-1 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] gap-6 items-start` |
| Khoảng cách | Giữa khối `gap-6` (24 px), trong thẻ `p-5 sm:p-6` (20–24 px), giữa trường form `gap-4` (16 px) |
| Màu | Nền thẻ `bg-white border border-ink/10`, nền vùng phụ `bg-mist`, chữ chính `text-ink`, chữ phụ `text-ink-soft`, nút chính `Button` tone `blue` (`bg-azure`), nút phụ `outlineInk` / `mist`, badge Đã duyệt `bg-good/15 text-good` + icon `CheckCircle2`, badge Nháp `bg-warn/15 text-warn` + icon `FileEdit`, cảnh báo trùng `bg-warn/10 border-warn/40 text-ink` + icon `AlertTriangle`, lỗi `StateNotice` tone `error` |
| Kiểu chữ | Tiêu đề trang từ `AdminPage`; tiêu đề thẻ `font-display text-xl font-bold text-ink`; nhãn trường `text-sm font-semibold text-ink`; mô tả/gợi ý `text-sm text-ink-soft`; ký hiệu IPA & JSON dùng `font-mono text-sm` |
| Bo góc, bóng | Thẻ chính `rounded-3xl`, thẻ con/ô nhập `rounded-2xl`, nút `rounded-full` (`Button`), badge `rounded-full px-3 py-1 text-xs font-semibold` |
| Component dùng lại | `AdminPage`, `Button` (`src/components/ui/button.tsx`), `StateNotice` (`src/features/admin/components/state-notice.tsx`), `lucide-react` (`AudioLines`, `Plus`, `FlaskConical`, `Volume2`, `Loader2`, `CheckCircle2`, `FileEdit`, `AlertTriangle`, `Trash2`, `Search`) |
| Trạng thái | **Mặc định**: chọn sẵn luật đầu tiên ở desktop (hoặc mở danh sách); **Hover**: thẻ danh sách `hover:bg-mist/60`, nút `Button` nhấc `-translate-y-0.5`; **Focus**: viền toàn cục `3px tangerine`; **Disabled/Loading**: nút Tạo audio/Lưu hiện `Loader2 animate-spin` + disabled; **Rỗng**: thẻ `bg-mist rounded-3xl p-6` với chữ "Chưa có luật lỗi phát âm nào. Tạo luật mới hoặc chạy lệnh `npm run db:seed:error-rules`." + nút **Tạo luật mới**; **Lỗi**: `StateNotice` tone `error` có `role="alert"` |
| Responsive | 375 px: 1 cột, thanh lọc cuộn ngang gọn, nút hành động wrap full-width, vùng chạm mọi nút/chip ≥ 44 px (`min-h-11`); 768 px: 1 cột rộng, input 2 cột (`sm:grid-cols-2`); 1280 px: 2 cột danh sách bên trái + soạn thảo/thử luật bên phải |
| Chuyển động | Chuyển tab Soạn luật / Thử luật và hiện cảnh báo dùng `transition-colors duration-200`, tuân `motion-reduce:transition-none` |
| A11y | Mọi input có `<label htmlFor>`, bộ lọc có `role="tablist"` hoặc `aria-pressed`, nút chỉ icon có `aria-label`, trạng thái luôn có **icon + chữ** (không chỉ màu), âm thanh tiếng Anh đặt `lang="en"`, vùng chạm ≥ 44 × 44 px |
| Chữ trên giao diện | Menu trái: `Lỗi phát âm`; Tiêu đề: `Lỗi phát âm`; Nút: `Tạo luật mới`, `Thử luật`, `Soạn luật`, `Tạo audio`, `Tạo audio cho tất cả`, `Nghe lại`, `Lưu thay đổi`, `Lưu luật mới`, `Đổi sang Đã duyệt`, `Đưa về Nháp`, `Xóa luật`; Bộ lọc: `Tất cả`, `Nháp`, `Đã duyệt`; Trạng thái rỗng: `Chưa có luật lỗi phát âm nào.`; Cảnh báo trùng: `Cảnh báo: điều kiện khớp trùng với luật khác` |

## 7. Các bước thực hiện

### Bước 1 — Migration DB, RLS và pgTAP

- [x] Xong
- **File:** `db/migrations/20261219223000_vn_error_rules_admin.sql` (tạo), `db/tests/01_lessons.test.sql` (sửa), `db/tests/18_vn_error_rule.test.sql` (tạo), `src/lib/db/types.ts` (cập nhật)
- **Làm gì:**
  - Tạo migration đúng SQL ở mục 4.
  - Sửa `db/tests/01_lessons.test.sql` dòng 11: thêm `slug, status` với giá trị `'test-final-sound', 'approved'` để test khách đọc được luật `approved` vẫn đạt.
  - Tạo `db/tests/18_vn_error_rule.test.sql` kiểm tra với `noidi_app`:
    1. Khách (không `app.user_id`) chỉ thấy luật `approved`, không thấy luật `draft`.
    2. Người học thường (`a@test.local`) chỉ thấy luật `approved`, không thấy `draft`, bị chặn (`42501`) khi INSERT/UPDATE/DELETE `vn_error_rule`, và không đọc được `vn_error_rule_match_log` (0 dòng).
    3. Admin (có dòng trong `admin_user`) thấy cả `draft` lẫn `approved`, INSERT/UPDATE/DELETE được `vn_error_rule`, đọc được `vn_error_rule_match_log`, bị chặn INSERT trực tiếp vào `vn_error_rule_match_log` (`42501`).
  - Cập nhật `src/lib/db/types.ts` (khớp cột mới của `vn_error_rule` và bảng `vn_error_rule_match_log`; điều phối viên sẽ chạy `npm run db:reset && npm run db:types && npm run db:test` để xác minh khớp 100%).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → 0 lỗi.
- **AC:** AC 1 (đọc/ghi chỉ admin, người học chỉ đọc luật đã duyệt).

### Bước 2 — Logic dùng chung `src/lib/scoring/error-rules.ts`

- [x] Xong
- **File:** `src/lib/scoring/error-rules.ts` (tạo), `src/lib/scoring/error-rules.test.ts` (tạo)
- **Dùng:** `normalizePhonemeToIpa` (`./phonemes`), `isConsonantPhoneme` (`../../features/scoring/feedback` hoặc giữ tập phụ âm/nguyên âm thuần trong `error-rules.ts` để `src/lib/scoring/` không phụ thuộc ngược vào `src/features/`), `AssessmentResult`, `WordScore` (`./types`), `LevelThreshold` (`./thresholds`).
- **Tạo ra:**
  - `MATCH_POSITIONS`, `MATCH_ERROR_TYPES`, `COMMON_VN_PHONEMES`
  - `normalizeMatchCondition(raw: unknown): { ok: true; value: ErrorRuleMatch } | { ok: false; message: string }`
  - `countSentences(text: string): number` (tách câu theo `.` / `!` / `?` sau khi trim; chuỗi không rỗng không có dấu kết câu tính là 1 câu)
  - `slugifyRuleTitle(input: string): string` (chuyển tiếng Việt không dấu thành kebab-case `^[a-z0-9]+(?:-[a-z0-9]+)*$`)
  - `validateErrorRuleInput(input: ErrorRuleDraftInput): ValidationResult<ValidatedErrorRuleInput>` — kiểm tra: `slug` hợp lệ, `titleVi` 3–120 ký tự, `explainVi` 10–320 ký tự & `countSentences <= 2`, `tipVi` 10–500 ký tự, `match` hợp lệ theo `normalizeMatchCondition`, `minimalPairs` ≥ 1 cặp (`wordA` và `wordB` khác rỗng & khác nhau), `drills` **đúng 3 câu** (mỗi câu `text` 3–200 ký tự), `priority` nguyên `1..1000`.
  - `findOverlappingRules(candidate: ErrorRuleMatch, existing: readonly Pick<VnErrorRuleRecord, "id" | "titleVi" | "status" | "match">[], excludeId?: string): RuleOverlapWarning[]` — chuẩn hóa IPA trước khi so sánh; trùng khi `phonemes` giao nhau (hoặc có `"*"`), `position` trùng hoặc một bên là `"any"`, `errorType` trùng hoặc một bên là `"any"`, và `Boolean(inCluster)` giống nhau.
  - `matchErrorRules(assessment: Pick<AssessmentResult, "words">, rules: readonly VnErrorRuleRecord[], options?: { threshold?: LevelThreshold; limit?: number }): MatchedErrorRule[]` — hàm ánh xạ duy nhất dùng cho cả Admin "Thử luật" và E06-US03.
  - `SAMPLE_ASSESSMENTS`: 4 kết quả chấm mẫu (mẫu 1: `"He works on Tuesday"` thiếu `/s/` ở cuối `"works"` với điểm `s: 18`; mẫu 2: `"I think this plan is solid"` sai `/θ/` đầu `"think"`; mẫu 3: `"We fixed the bug"` rút gọn cụm phụ âm cuối `"fixed"`; mẫu 4: `"Let's confirm the schedule"` sai trọng âm `"confirm"`).
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/scoring/error-rules.test.ts` → tất cả test đạt.
- **AC:** AC 2, AC 3, AC 4.

### Bước 3 — Bộ 22 luật khởi đầu & lệnh seed

- [x] Xong
- **File:** `db/seed/vn-error-rules.json` (tạo), `db/scripts/seed-error-rules.mjs` (tạo), `db/scripts/seed.mjs` (sửa), `package.json` (sửa), `src/lib/scoring/error-rules-seed.test.ts` (tạo)
- **Làm gì:**
  - Tạo `db/seed/vn-error-rules.json` gồm 22 luật tiếng Việt chất lượng cao phủ đầy đủ các nhóm âm của E06-US03: âm cuối `/s/, /z/, /t/, /d/, /k/, /v/, /l/`, cụm phụ âm đầu & cuối, `/θ/` đầu & cuối, `/ð/` đầu, `/ʃ/–/s/` đầu & cuối, `/ʒ/`, `/dʒ/`, `/tʃ/`, `/r/–/l/` đầu từ, nguyên âm dài–ngắn `/i/–/ɪ/`, `/u/–/ʊ/`, `/æ/–/ɛ/`, trọng âm từ nhiều âm tiết. Mỗi luật có đủ `slug`, `priority`, `match`, `titleVi`, `explainVi` (≤ 2 câu), `tipVi`, ≥ 1 cặp từ tối thiểu có IPA, đúng 3 câu luyện ngữ cảnh công việc.
  - Tạo `db/scripts/seed-error-rules.mjs`: export `seedErrorRules({ status = "approved", force = false } = {})` dùng `connect()` từ `./lib.mjs`, đọc `db/seed/vn-error-rules.json`, upsert idempotent (`on conflict (slug) do nothing`, hoặc `do update` khi `--force`). Chạy trực tiếp từ CLI khi được invoke.
  - Thêm `"db:seed:error-rules": "node --env-file-if-exists=.env.local db/scripts/seed-error-rules.mjs"` vào `package.json` và gọi `await seedErrorRules()` trong `db/scripts/seed.mjs`.
  - Tạo `src/lib/scoring/error-rules-seed.test.ts` kiểm tra file JSON có ≥ 20 luật, không trùng `slug`, mọi luật đều vượt qua `validateErrorRuleInput()`, và mẫu `"works"` thiếu `/s/` khớp đúng luật `missing-final-s`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/scoring/error-rules-seed.test.ts` → đạt.
- **AC:** AC 5.

### Bước 4 — Storage `.mp3` & TTS server (`POST /api/admin/error-rules/tts`)

- [x] Xong
- **File:** `src/lib/storage/objects.ts` (sửa), `src/lib/storage/objects.test.ts` (sửa), `src/lib/tts/error-rule-tts.ts` (tạo), `src/lib/tts/error-rule-tts.test.ts` (tạo), `src/app/api/admin/error-rules/tts/route.ts` (tạo), `src/app/api/admin/error-rules/tts/route.test.ts` (tạo)
- **Làm gì:**
  - `src/lib/storage/objects.ts`: thêm `".mp3": "audio/mpeg"` vào `CONTENT_TYPES` và `".mp3"` vào `ALLOWED.lessons` (KHÔNG thêm `.wav` vào `lessons`).
  - `src/lib/tts/error-rule-tts.ts`:
    - `DEFAULT_TTS_VOICE = "en-US-JennyNeural"`
    - `escapeXml(text: string): string` & `buildTtsSsml(text: string, voice?: string): string`
    - `buildFakeMp3Bytes(text: string): Uint8Array` — tạo ~20 khung MPEG-1 Layer 3 128 kbps 44.1 kHz hợp lệ (header `0xff 0xfb 0x90 0x00`, mỗi khung 417 byte) xác định theo độ dài `text`.
    - `resolveErrorRuleTtsProvider(): "azure" | "fake" | null` — trả `"azure"` khi có cả `AZURE_SPEECH_KEY` và `AZURE_SPEECH_REGION`; chỉ trả `"fake"` khi `process.env.NOIDI_TTS_FAKE === "1"`; thiếu cả hai trả `null` (fail-closed).
    - `synthesizeErrorRuleAudio({ slug, slot, text, fetchImpl? }): Promise<{ audioPath: string; audioUrl: string; provider: "azure" | "fake" }>`:
      - Validate `slug` (`^[a-z0-9-]+$`), `slot` (`^[a-z0-9_-]{1,32}$`), `text` (1..250 ký tự sau trim).
      - Gọi Azure REST `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1` với `Ocp-Apim-Subscription-Key`, `Content-Type: application/ssml+xml`, `X-Microsoft-OutputFormat: audio-24khz-48kbitrate-mono-mp3`, `User-Agent: noidi-admin-tts`, timeout 8000 ms, không gửi PII/cookie, redact `AZURE_SPEECH_KEY` nếu có lỗi.
      - Tính `hash = sha256(voice + ":" + text).slice(0, 10)`, lưu vào `lessons` bằng `putObject("lessons", "error-rules/${slug}/${slot}-${hash}.mp3", bytes, { overwrite: true })`, trả `{ audioPath, audioUrl: lessonMediaUrl(audioPath), provider }`.
  - `src/app/api/admin/error-rules/tts/route.ts`: kiểm `Origin` bằng `resolveAppOrigin`, kiểm `getCurrentUser()` (`401` nếu null, `403` nếu `!user.isAdmin`), đọc body giới hạn 4 KB bằng `readLimited`, gọi `synthesizeErrorRuleAudio`, trả JSON với `Cache-Control: no-store`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/storage/objects.test.ts src/lib/tts/error-rule-tts.test.ts src/app/api/admin/error-rules/tts/route.test.ts` → đạt.
- **AC:** Kỳ vọng (Tạo audio & nghe lại), Trọng tâm review (SSML escape, fail-closed, auth, không rò PII).

### Bước 5 — Admin DAL, Server Actions, Nav & Copy

- [x] Xong
- **File:** `src/features/admin/error-rules.ts` (tạo), `src/app/admin/error-rules/actions.ts` (tạo), `src/app/admin/error-rules/actions.test.ts` (tạo), `src/features/admin/nav.ts` (sửa), `src/content/admin.ts` (sửa)
- **Làm gì:**
  - `src/features/admin/error-rules.ts`:
    - `listAdminErrorRules()`: `requireAdmin("/admin/error-rules")` → `withUser(admin, ...)` query `vn_error_rule` LEFT JOIN đếm `vn_error_rule_match_log` trong 7 ngày (`matched_at >= now() - interval '7 days'`) + email `approved_by`, sắp xếp theo `priority asc, created_at desc`.
    - `createAdminErrorRule`, `updateAdminErrorRule`, `setAdminErrorRuleStatus`, `deleteAdminErrorRule`: đều gọi `requireAdmin` + `withUser`.
    - `getTtsAvailability()`: trả `{ available: boolean; provider: "azure" | "fake" | null }` để UI biết có bật nút Tạo audio hay hiện hướng dẫn cấu hình.
  - `src/app/admin/error-rules/actions.ts`: `"use server"`; `saveErrorRuleAction`, `setErrorRuleStatusAction`, `deleteErrorRuleAction`.
    - `saveErrorRuleAction`: kiểm `requireAdmin`, validate bằng `validateErrorRuleInput()`, kiểm `findOverlappingRules()` với danh sách luật hiện có (trả `overlaps` để UI cảnh báo), lưu vào DB (`revalidatePath("/admin/error-rules")`). Nếu trùng `slug` (`23505`) trả lỗi tiếng Việt rõ ràng.
    - `setErrorRuleStatusAction`: khi đổi sang `approved`, kiểm tra luật đạt `validateErrorRuleInput()` **và** đủ audio cho cả 3 câu luyện (`drills.every(d => Boolean(d.audioPath))`); thiếu thì trả `{ ok: false, message: "Cần tạo audio cho đủ 3 câu luyện trước khi duyệt luật." }`.
  - `src/features/admin/nav.ts`: thêm `{ label: adminCopy.errorRules, href: "/admin/error-rules", icon: AudioLines }` sau `lessons`.
  - `src/content/admin.ts`: thêm `errorRules: "Lỗi phát âm"` và `errorRulesPage` chứa đầy đủ chuỗi tiếng Việt theo mục 6.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/app/admin/error-rules/actions.test.ts` → đạt.
- **AC:** AC 1, AC 2, AC 3.

### Bước 6 — Giao diện `/admin/error-rules`

- [x] Xong
- **File:** `src/app/admin/error-rules/page.tsx` (tạo), `src/features/admin/components/error-rules-client.tsx` (tạo), `src/features/admin/components/error-rule-editor.tsx` (tạo), `src/features/admin/components/error-rule-tester.tsx` (tạo)
- **Skill:** `react-best-practices`: `async-suspense-boundaries`, `rerender-derived-state-no-effect`, `rendering-conditional-render`; `composition-patterns`: `architecture-avoid-boolean-props`
- **Làm gì:**
  - `page.tsx`: Server Component bọc `AdminPage` + `Suspense` (giống `src/app/admin/settings/ai/page.tsx`), gọi `listAdminErrorRules()` và `getTtsAvailability()`, truyền xuống `ErrorRulesClient`.
  - `error-rules-client.tsx` (`"use client"`): quản lý danh sách luật trong state (cập nhật ngay khi lưu/đổi trạng thái/xóa), bộ lọc trạng thái (`all` / `draft` / `approved`), tìm kiếm theo tên/âm vị/slug, chuyển chế độ panel phải (`"editor"` | `"tester"`), hiển thị danh sách luật kèm badge trạng thái (icon + chữ), âm vị, vị trí, số lần khớp 7 ngày.
  - `error-rule-editor.tsx` (`"use client"`):
    - Form soạn/sửa luật theo đúng UI spec mục 6: chip chọn nhanh âm vị IPA phổ biến + ô nhập tự do, select vị trí & loại lỗi, ngưỡng điểm, checkbox cụm phụ âm, mức ưu tiên, xem trước JSON điều kiện khớp.
    - Tên lỗi, slug tự sinh từ tên khi tạo mới (có thể chỉnh), giải thích kèm bộ đếm số câu (`1/2 câu`, `2/2 câu`, cảnh báo đỏ nếu `> 2 câu`), mẹo khẩu hình.
    - Cặp từ tối thiểu (thêm/xóa cặp, tối thiểu 1 cặp): mỗi từ có nút **Tạo audio** gọi `POST /api/admin/error-rules/tts` và nút **Nghe lại** phát trực tiếp qua `new Audio(lessonMediaUrl(path))`.
    - Đúng 3 câu luyện: nút **Tạo audio cho tất cả** (chạy tuần tự các câu + cặp từ chưa có hoặc đã đổi chữ) và nút **Tạo audio** / **Nghe lại** cho từng câu.
    - Banner cảnh báo `overlaps` khi lưu nếu trùng điều kiện khớp; nút **Đổi sang Đã duyệt** / **Đưa về Nháp**; nút **Xóa luật** có bước xác nhận ngắn gọn.
  - `error-rule-tester.tsx` (`"use client"`):
    - Chọn 1 trong 4 kết quả chấm mẫu (`SAMPLE_ASSESSMENTS`, mặc định mẫu 1 thiếu `/s/` ở cuối `"works"`) hoặc chuyển sang ô dán JSON `AssessmentResult`.
    - Bấm **Thử luật** → gọi trực tiếp `matchErrorRules(parsed, rulesToTest)` (gồm toàn bộ luật hiện có + bản nháp đang sửa nếu đang mở editor), hiển thị từng từ kèm điểm âm vị và danh sách luật khớp (phân biệt rõ badge `Đã duyệt` vs `Nháp` và giải thích/mẹo sẽ hiện cho người học).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → 0 lỗi.
- **AC:** AC 2, AC 3, AC 4 và toàn bộ mục Kỳ vọng / User journey.

### Bước 7 — Cập nhật tài liệu kiến trúc

- [x] Xong
- **File:** `docs/context/architecture.md` (sửa)
- **Làm gì:** Cập nhật mục Hiện trạng repo ghi ngắn gọn về `/admin/error-rules`, mở rộng `vn_error_rule` + `vn_error_rule_match_log`, `src/lib/scoring/error-rules.ts`, TTS REST `/api/admin/error-rules/tts`, và lệnh `npm run db:seed:error-rules`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs` → tất cả đạt.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC 1 + Trọng tâm 1 (RLS phân quyền) | pgTAP | `db/tests/18_vn_error_rule.test.sql` | Khách/user thường chỉ SELECT `approved`, bị chặn INSERT/UPDATE/DELETE (`42501`), không đọc `vn_error_rule_match_log`; admin đọc/ghi/xóa toàn bộ `vn_error_rule` và đọc `vn_error_rule_match_log` |
| AC 1 + Trọng tâm 1 (API auth) | unit | `src/app/api/admin/error-rules/tts/route.test.ts`, `src/app/admin/error-rules/actions.test.ts` | 401 chưa đăng nhập, 403 sai Origin hoặc user thường |
| AC 2 (schema & form validation) | unit | `src/lib/scoring/error-rules.test.ts`, `src/app/admin/error-rules/actions.test.ts` | Từ chối giải thích > 2 câu, < 3 câu luyện, thiếu cặp từ, `match` sai schema |
| AC 3 + Trọng tâm 5 (trùng điều kiện khớp) | unit | `src/lib/scoring/error-rules.test.ts`, `src/app/admin/error-rules/actions.test.ts` | Cảnh báo khi trùng chính xác, trùng qua biến thể IPA (`SH`/`ʃ`, `r`/`ɹ`), hoặc trùng qua `position: "any"` |
| AC 4 (Thử luật dùng chung matcher) | unit | `src/lib/scoring/error-rules.test.ts` | Khớp thiếu `/s/` cuối `"works"`, `/θ/` đầu từ, cụm phụ âm, trọng âm từ; không khớp trả mảng rỗng |
| AC 5 (seed ≥ 20 luật) | unit | `src/lib/scoring/error-rules-seed.test.ts` | File `vn-error-rules.json` có ≥ 20 luật, không trùng slug, 100% đạt validator, khớp mẫu `"works"` |
| Trọng tâm 2, 3, 4 (TTS SSML, fail-closed, no PII) | unit | `src/lib/tts/error-rule-tts.test.ts` | Escape ký tự XML/SSML, giới hạn độ dài, fail-closed khi thiếu key & `NOIDI_TTS_FAKE !== "1"`, không gửi PII, redact key trong lỗi |
| UI responsive 375/768/1280 & user journey | Playwright | Kiểm tra trực tiếp ở Pha 3b | Mở `/admin/error-rules`, lọc, tạo luật, tạo audio (Fake TTS), thử luật `"works"`, duyệt luật, 0 lỗi console |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

Ngoài sandbox (điều phối viên):
```bash
npm run db:reset
npm run db:types
npm run db:seed:error-rules
npm run db:seed:error-rules
node scripts/agents/verify.mjs db
npm run build
```

## 10. Không được làm

- Không thêm thư viện npm mới.
- Không cho `.wav` vào `ALLOWED.lessons` (phá test `objects.test.ts`).
- Không đọc hoặc sửa `.env*` thật; không rò rỉ `AZURE_SPEECH_KEY` vào response/log.
- Không commit hoặc push trong Pha 3 (do điều phối viên làm ở Pha 4).

## 11. Câu hỏi còn mở

(Trống.)
