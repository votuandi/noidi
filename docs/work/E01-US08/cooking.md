---
id: E01-US08
status: implemented
implementer: codex
updated: 2026-11-06
pr: https://github.com/votuandi/noidi/pull/12
---

# Cooking · E01-US08 · Khung Admin CMS: dashboard và menu trái

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:** layout `/admin` (menu trái ≥ 1024 px, ngăn kéo `<dialog>` dưới 1024 px, breadcrumb, tiêu đề, `noindex`); file khai báo menu duy nhất; `/admin` → `/admin/dashboard`; dashboard (3 ô số bài theo trạng thái DB, "Đang sản xuất", link PostHog/Sentry); `/admin/lessons`; `/admin/lessons/[slug]` (xem brief + kịch bản); DAL đọc `NOIDI_CONTENT_DIR` + trạng thái kịch bản 3 mức khớp pipeline; unit, pytest, e2e.

**Không làm:** sửa/sinh/tạo bài, nút chạy pipeline (E01-US09); danh sách bài trên DB, xuất bản (E01-US05); mục menu khác; nhúng số liệu PostHog/Sentry; server action mới; ghi DB hay file.

## 2. Chuẩn bị (điều phối viên làm trước)

| Loại | Tên | Phiên bản / giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| npm | `yaml` | `2.9.1` (đã cài, `package.json` + lock đã đổi) | Chỉ import trong file server |
| env | `NOIDI_ADMIN_POSTHOG_URL` | `https://eu.posthog.com/project/12345/dashboard/67890` | Server, không bí mật; thêm vào `.env.example` |
| env | `NOIDI_ADMIN_SENTRY_URL` | `https://noidi.sentry.io/issues/` | Như trên |

### Đã chuẩn bị và sự thật đã kiểm

File đã làm sẵn — **không sửa**, sai thì báo Chặn:

| Đường dẫn | Nội dung |
| --- | --- |
| `supabase/migrations/20261106120000_admin_read_lessons.sql` | Policy SELECT `(select public.is_admin())` cho `lesson`, `lesson_content` (authenticated). Đã `db:reset`; `database.types.ts` không đổi |
| `supabase/tests/06_admin_read_lessons.test.sql` | pgTAP 9 ca: admin thấy draft/archived, không ghi; người học/anon không thấy. `npm run db:test` đạt 133/133 |
| `pipeline/tests/fixtures/approval/approved-script.json` | Kịch bản `status: approved` có chuỗi khó (tiếng Việt, `"`, `\`, `\n`, `\t`, `\u0001`, emoji); `approval.sha256` = `740a92645a0052456d265ce8e5b47f1aa891df46ba3b2cc99cdeb2b1f715157b` do `content_hash()` Python tính; `approval_state()` → `approved` |

Sự thật đã kiểm:

- Hash Python (`pipeline/src/noidi_pipeline/lesson/approval.py:16-18`): bỏ khóa `status`, `approval`; `json.dumps(sort_keys=True, separators=(",", ":"), ensure_ascii=False)`; sha256 hex UTF-8. Trong Node, `JSON.stringify` của object đã sắp khóa đệ quy bằng `Object.keys(v).sort()` cho **đúng** hash fixture (đã chạy thử). Giới hạn đã biết: số thực dạng `1.0` lệch (Python `1.0`, JS `1`) — schema kịch bản chỉ có số nguyên, chấp nhận.
- `approval_state` (`approval.py:21-27`): `status !== "approved"` → `draft`; `approval.sha256 === hash` → `approved`; còn lại `modified`.
- `server-only`: Next 16.4 tự xử lý, không cần cài (`node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md:584`); kiểu ở `node_modules/next/types/global.d.ts:57`. Vitest **không** resolve được `server-only` → file có `import "server-only"` không được import trong unit test.
- Layout không render lại khi điều hướng; kiểm quyền ở trang/DAL (`node_modules/next/dist/docs/01-app/02-guides/authentication.md:1356-1362`).
- Cache Components: đọc `params`, cookies, fs phải nằm trong `<Suspense>`; truyền promise `params` xuống component con rồi `await` ở đó (`node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md:480-530`). `getCurrentUser()` đã gọi `connection()`.
- `outputFileTracingExcludes`: khóa là glob route (picomatch), giá trị là glob file từ gốc project (`node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/output.md:93-125`).
- Brief (`content/lessons/*/brief.yaml`): `topic`, `title`, `situation`, `cefr`, `speakers[{id,name,accent,role}]`, `focus[]`. Kịch bản (`script.json`): `id, cefr, form, speakers, lines[{id,speaker,text}], vocab[{term,lineId}], keyPoints[], focus[{point,lineIds}], generator, status, approval?{by,at,sha256}`.
- Lệnh pipeline: `noidi lesson script <slug>`, `noidi lesson approve <slug> --by "<tên>"`.

Bước cần Docker/dev server (e2e, `db`): viết code, ghi "chưa xác minh được"; điều phối viên chạy mục 9.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/features/admin/script-state.ts` (+ `.test.ts`) | tạo | Hash chuẩn hóa, trạng thái kịch bản | 1 |
| `pipeline/tests/test_lesson_approval.py` | sửa | Ca đối chiếu fixture | 1 |
| `src/features/admin/content-dir.ts` (+ `.test.ts`) | tạo | Đọc thư mục nội dung (thuần, nhận `root`) | 2 |
| `src/features/admin/monitoring-links.ts` (+ `.test.ts`) | tạo | Đọc 2 URL theo dõi | 2 |
| `src/features/admin/data.ts` | tạo | DAL `server-only` + `requireAdmin` | 3 |
| `src/features/admin/nav.ts` (+ `.test.ts`) | tạo | Khai báo menu, hàm mục đang mở | 4 |
| `src/content/admin.ts` | tạo | Mọi chuỗi admin | 4 |
| `src/features/admin/components/*.tsx` | tạo | Khung, menu, ngăn kéo, trạng thái, nhãn | 5 |
| `src/app/admin/layout.tsx` | tạo | Layout chung | 5 |
| `src/app/admin/page.tsx` | sửa (thay hết) | Redirect | 6 |
| `src/app/admin/dashboard/page.tsx`, `src/app/admin/lessons/page.tsx`, `src/app/admin/lessons/[slug]/page.tsx` | tạo | 3 trang | 6, 7 |
| `src/content/auth.ts` | sửa | Xóa `adminDescription` (và `back` nếu không còn ai dùng) | 6 |
| `next.config.ts` | sửa | Loại `content/**` khỏi trace | 8 |
| `tests/e2e/e01-us08-admin.spec.ts` | tạo | E2E | 8 |
| `tests/e2e/e00-us02-auth.spec.ts` | sửa | `/admin` → `/admin/dashboard` | 8 |
| `.env.example`, `docs/context/architecture.md`, `docs/context/design-system.md` | sửa | Biến mới, hiện trạng, component | 8 |

## 4. Dữ liệu

Không có migration mới ngoài file đã chuẩn bị. Kiểu dùng chung (đặt trong `content-dir.ts`, export):

```ts
export type ScriptState = "draft" | "approved" | "modified";
export type ProductionLessonSummary = {
  slug: string;
  title: string | null;          // từ brief.title; null nếu brief hỏng
  cefr: string | null;
  accents: string[];             // accent duy nhất của speakers (brief, nếu không có thì script), giữ thứ tự
  script: ScriptState | "missing" | "invalid";  // invalid = script.json không parse được
  briefValid: boolean;
  updatedAt: Date;               // mtime lớn nhất của các file trực tiếp trong thư mục bài
};
export type ContentResult<T> = { kind: "ok"; data: T } | { kind: "unavailable" };
```

## 5. API / hợp đồng

Không có route handler, không có server action mới. DAL (`data.ts`):

| Hàm | Trả về | Ghi chú |
| --- | --- | --- |
| `getLessonStatusCounts()` | `Promise<{ kind: "ok"; counts: Record<"draft"\|"published"\|"archived", number> } \| { kind: "error" }>` | `requireAdmin("/admin/dashboard")`; `createServerSupabaseClient()` → `.from("lesson").select("status")`; lỗi/throw → `error` |
| `listProductionLessons()` | `Promise<ContentResult<ProductionLessonSummary[]>>` | `requireAdmin("/admin/lessons")` |
| `getProductionLesson(slug)` | `Promise<ContentResult<ProductionLessonDetail> \| { kind: "not-found" }>` | `requireAdmin(\`/admin/lessons/${slug}\`)` (slug đã kiểm) |
| `getMonitoringLinks()` | `{ posthog: string \| null; sentry: string \| null }` | Đọc `process.env` qua `parseMonitoringUrl` |

## 6. UI spec

Chung: chỉ token trong `docs/context/design-system.md`; icon `lucide-react` `size-5` (mục menu), `size-4` (nhãn); mọi chuỗi lấy từ `src/content/admin.ts`; chữ tiếng Anh của bài học (`situation`, `role`, lời thoại, từ vựng, ý chính) đặt `lang="en"`. Focus dùng viền toàn cục.

### Layout — `src/app/admin/layout.tsx`

1280 px:

```
┌──────────────┬──────────────────────────────────────┐
│ [Logo NóiĐi] │ Quản trị › Bài học                   │
│ QUẢN TRỊ     │ Bài học                     (h1)     │
│ ▣ Tổng quan  │                                      │
│ ▢ Bài học    │ <nội dung>                           │
│              │                                      │
│ ──────────── │                                      │
│ admin@x.com  │                                      │
│ ↗ Xem trang… │                                      │
│ ⇥ Đăng xuất  │                                      │
└──────────────┴──────────────────────────────────────┘
```

375 px: thanh trên `☰  [Logo]`, nội dung bên dưới; ☰ mở ngăn kéo trái chứa đúng khối menu trái.

| Mục | Giá trị |
| --- | --- |
| Khung | `div.flex min-h-dvh flex-1 flex-col lg:flex-row`; `metadata = { title: "Quản trị · NóiĐi", robots: { index: false, follow: false } }` |
| Menu trái (≥ 1024) | `aside` `hidden lg:flex w-72 shrink-0 flex-col border-r border-ink/10 bg-white p-5 lg:sticky lg:top-0 lg:h-dvh`; Logo (`href="/admin/dashboard"`, label "NóiĐi, về Tổng quan"); dưới logo `mt-6 px-3 text-sm font-semibold uppercase tracking-wide text-ink-soft` "Quản trị"; `nav aria-label="Quản trị"` `mt-2`; chân `mt-auto border-t border-ink/10 pt-4` |
| Mục menu | `Link` `flex min-h-11 items-center gap-3 rounded-xl px-3 text-base text-ink hover:bg-mist`; mục đang mở: thêm `bg-mist font-semibold`, icon `text-azure`, `aria-current="page"`; thường: icon `text-ink-soft`. Danh sách `ul.flex flex-col gap-1` |
| Chân menu | email `truncate px-3 py-2 text-sm text-ink-soft`; link "Xem trang người học" (`/library`, icon `BookOpen`) cùng kiểu mục menu; `form action={signOut}` với `button type="submit"` cùng kiểu mục menu, icon `LogOut`, chữ "Đăng xuất" |
| Thanh trên (< 1024) | `header.lg:hidden sticky top-0 z-10 flex h-16 items-center gap-2 border-b border-ink/10 bg-white px-5 sm:px-8`; nút ☰ `size-11 inline-flex items-center justify-center rounded-full text-ink hover:bg-mist`, icon `Menu`, `aria-label="Mở menu"`, `aria-haspopup="dialog"`, `aria-expanded` theo trạng thái |
| Ngăn kéo | `<dialog aria-label="Menu quản trị">` mở bằng `showModal()`; lớp `m-0 h-dvh max-h-dvh w-72 max-w-full bg-white p-0 backdrop:bg-ink/40`; bên trong `div.flex h-full flex-col p-5` chứa nút đóng (`X`, `size-11`, `aria-label="Đóng menu"`, căn phải trên cùng) rồi đúng khối menu trái. Đóng khi: Esc (mặc định của dialog), bấm nền (sự kiện `click` có `event.target === dialog`), bấm một `a` bên trong, đổi `pathname`. Khi mở: `document.documentElement.style.overflow = "hidden"`, đóng thì trả lại. Focus khi mở: nút đóng (`autoFocus`); khi đóng: trình duyệt trả focus về ☰ |
| Chuyển động | Mở: khối trong trượt `x: -16 → 0` + `opacity 0 → 1`, 0.2 s, easing `[0.22, 1, 0.36, 1]` (`motion/react`); `useReducedMotion()` → chỉ opacity. Đóng: tức thì |
| Vùng nội dung | `main#admin-main.min-w-0 flex-1` → `div.mx-auto w-full max-w-5xl px-5 py-8 sm:px-8 lg:py-10` |
| Responsive | 375/768: thanh trên + ngăn kéo; 1280: menu trái, không có ☰ |

### Khung trang — `AdminPage`

`breadcrumb`: `nav aria-label="Đường dẫn"` → `ol.flex flex-wrap items-center gap-1 text-sm text-ink-soft`; mục có `href` là `Link` `hover:text-ink hover:underline underline-offset-4`, ngăn bằng `ChevronRight size-4` `aria-hidden`; mục cuối `span aria-current="page" text-ink`. `h1` `mt-2 font-display text-3xl leading-[1.12] font-extrabold tracking-tight text-ink sm:text-4xl`. Nội dung `mt-8 flex flex-col gap-10`. Khối con: `section` có `h2` `font-display text-2xl font-bold text-ink` + nội dung `mt-4`.

### Dashboard — `/admin/dashboard`

Breadcrumb: `Quản trị` (cuối). Tiêu đề "Tổng quan".

```
Trên hệ thống
┌ Nháp ─────┐ ┌ Đã xuất bản ┐ ┌ Đã gỡ ────┐   (1 cột 375; 3 cột từ sm)
│ 0         │ │ 2           │ │ 0         │
└───────────┘ └─────────────┘ └───────────┘
Đang sản xuất
 • Cập nhật ngắn trong daily standup        [✎ Kịch bản · chờ duyệt]
   standup-update-a2
Theo dõi
 [PostHog ↗] [Sentry ↗]
```

- Ô số: `ul.grid gap-4 sm:grid-cols-3`; mỗi ô `li.rounded-2xl bg-mist p-5`: nhãn `text-sm text-ink-soft`, số `mt-1 font-display text-4xl font-extrabold text-ink`. Tổng 0 → dưới lưới `p.mt-4 text-sm text-ink-soft` "Chưa có bài nào trên hệ thống."
- Lỗi DB: thay lưới bằng `StateNotice tone="error"`: "Không kết nối được cơ sở dữ liệu. Kiểm tra Supabase rồi tải lại trang." + `ButtonLink tone="mist" href="/admin/dashboard"` "Tải lại".
- Đang sản xuất: `ul.divide-y divide-ink/10 rounded-2xl border border-ink/10`; mỗi `li.flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between`: trái `Link` tới `/admin/lessons/<slug>` (`inline-flex min-h-11 items-center font-semibold text-ink hover:text-azure`, chữ = title hoặc slug nếu title null) + slug `text-sm text-ink-soft`; phải `StepBadge`. Rỗng: `StateNotice` "Chưa có bài nào đang sản xuất. Tạo bài bằng lệnh `noidi lesson new <slug>`." (`<code>` `rounded bg-mist px-1.5 text-sm`). Không có thư mục: `StateNotice` "Chỉ có khi chạy local. Bản deploy không đọc thư mục nội dung."
- Theo dõi: `div.flex flex-wrap gap-3`; có URL → `a target="_blank" rel="noopener noreferrer"` kiểu `ButtonLink` tone `outline` (dùng `buttonBase`, `buttonTones.outline` từ `src/components/ui/button-tones.ts`), chữ "PostHog" / "Sentry" + `ArrowUpRight size-4 aria-hidden` + `span.sr-only` " (mở tab mới)". Thiếu URL → `p.text-sm text-ink-soft` "PostHog: chưa cấu hình `NOIDI_ADMIN_POSTHOG_URL`." (Sentry tương tự).
- Đang tải (Suspense mỗi khối): `div.h-28 rounded-2xl bg-mist animate-pulse motion-reduce:animate-none` `aria-hidden`.

### Bài học — `/admin/lessons`

Breadcrumb: `Quản trị` → `/admin/dashboard`, `Bài học`. Tiêu đề "Bài học". Mô tả `text-base text-ink-soft`: "Bài đang sản xuất trong thư mục nội dung trên máy này."

- ≥ 768 (`md`): `table.w-full text-left` trong `div.overflow-x-auto rounded-2xl border border-ink/10`; `thead` `bg-mist text-sm text-ink-soft`, `th scope="col" px-4 py-3 font-semibold`; `td px-4 py-3 align-middle`, hàng `border-t border-ink/10`. Cột: **Bài** (link title như dashboard + slug `text-sm text-ink-soft`), **CEFR**, **Giọng** (`accents.join(", ")`), **Kịch bản** (`ScriptBadge`), **Cập nhật** (`time dateTime=ISO`, `Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" })`). Thiếu giá trị → "—".
- < 768: `ul.flex flex-col gap-3`, mỗi `li.rounded-2xl border border-ink/10 p-4`: link title, slug, dòng `text-sm text-ink-soft` "B1 · en-US · Cập nhật 06/11/2026 09:30", `ScriptBadge` `mt-2`. Bảng `hidden md:block`, danh sách `md:hidden`.
- Rỗng / không có thư mục: như dashboard.

### Chi tiết bài — `/admin/lessons/[slug]`

Breadcrumb: `Quản trị`, `Bài học` → `/admin/lessons`, `<title hoặc slug>`. Tiêu đề = title hoặc slug. Dưới tiêu đề `div.mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-soft`: slug · CEFR · `ScriptBadge`.

- **Brief** (`section`): `dl.grid gap-4 rounded-3xl bg-mist p-5 sm:grid-cols-[10rem_1fr] sm:p-8`; `dt.text-sm font-semibold text-ink-soft`, `dd.text-base text-ink`. Hàng: "Chủ đề" (topic), "CEFR", "Tình huống" (`lang="en"`), "Người nói" (mỗi người một dòng: `Linh — <span lang="en">Junior developer</span> · en-US`), "Trọng tâm phát âm" (`focus.join(", ")`). Brief hỏng: `StateNotice tone="error"` "Không đọc được brief.yaml. Kiểm tra cú pháp YAML."
- **Kịch bản** (`section`): không có → `StateNotice` "Chưa có kịch bản. Sinh bằng lệnh `noidi lesson script <slug>`."; hỏng → `StateNotice tone="error"` "Không đọc được script.json. Kiểm tra cú pháp JSON.". Có: `ol.flex flex-col gap-4`, mỗi `li`: tên người nói `text-sm font-semibold text-ink-soft` (tên từ `speakers`, không có thì id), lời `p lang="en" text-lg leading-relaxed text-ink`.
- **Từ vựng mục tiêu**: `ul.flex flex-wrap gap-2`, `li.rounded-full bg-mist px-3 py-1 text-sm text-ink` `lang="en"`.
- **Ý chính**: `ul.list-disc pl-5 flex flex-col gap-2 text-base` `lang="en"`.
- **Trọng tâm**: mỗi mục "final-s — câu s4, s5, s6".
- **Duyệt** (`p.text-sm text-ink-soft`): approved → "Đã duyệt bởi <by> lúc <at định dạng như trên>."; modified → "Kịch bản đã bị sửa sau khi duyệt. Duyệt lại bằng `noidi lesson approve <slug> --by \"<tên>\"`."; draft → "Chưa duyệt. Duyệt bằng `noidi lesson approve <slug> --by \"<tên>\"`."
- Slug sai/không tồn tại → `notFound()`. Không có thư mục → `StateNotice` "Chỉ có khi chạy local…" (như trên).

### Component nhỏ

- `StateNotice({ tone?: "info" | "error"; children; action?: ReactNode })`: `div.flex items-start gap-3 rounded-2xl border p-5`; info `border-ink/10 bg-white`, icon `Info text-ink-soft`, `role="status"`; error `border-bad/30 bg-white`, icon `TriangleAlert text-bad`, `role="alert"`; chữ `text-base text-ink`.
- `ScriptBadge({ state: ProductionLessonSummary["script"] })` và `StepBadge` (cùng hình, khác chữ): `span.inline-flex min-h-7 items-center gap-1.5 rounded-full bg-mist px-3 text-sm font-medium text-ink`, icon `size-4`:

| state | ScriptBadge | StepBadge | Icon + màu |
| --- | --- | --- | --- |
| `missing` | Chưa có | Brief · chờ sinh kịch bản | `FileText text-ink-soft` |
| `draft` | Nháp | Kịch bản · chờ duyệt | `PencilLine text-azure` |
| `modified` | Đã sửa sau duyệt | Kịch bản · sửa sau duyệt | `TriangleAlert text-warn` |
| `approved` | Đã duyệt | Kịch bản · đã duyệt | `CircleCheck text-good` |
| `invalid` | Lỗi đọc file | Lỗi đọc file | `CircleX text-bad` |

## 7. Các bước thực hiện

### Bước 1 — Trạng thái kịch bản khớp pipeline

- [x] Xong
- **File:** `src/features/admin/script-state.ts`, `script-state.test.ts`; sửa `pipeline/tests/test_lesson_approval.py`.
- **Tạo ra:** `canonicalJson(value: unknown): string` (sắp khóa đệ quy, mảng giữ thứ tự, rồi `JSON.stringify`); `scriptContentHash(script: Record<string, unknown>): string` (bỏ `status`, `approval`; sha256 hex qua `node:crypto`); `scriptState(script: Record<string, unknown>): ScriptState` (logic như mục 2). Không `server-only` (để unit test được).
- **Test TS:** đọc fixture `pipeline/tests/fixtures/approval/approved-script.json` → `scriptContentHash` === `approval.sha256`, `scriptState` === `"approved"`; thêm `"x"` vào `lines[0].text` → `"modified"`; `status: "draft"` → `"draft"`; `status: "approved"` không có `approval` → `"modified"`; đổi thứ tự khóa không đổi hash.
- **Test Python:** `test_hash_fixture_matches_web`: `content_hash(fixture) == fixture["approval"]["sha256"]` và `approval_state(fixture) == "approved"` (đường dẫn qua `Path(__file__).parent / "fixtures" / "approval" / "approved-script.json"`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test pipeline` → đạt.
- **AC:** trạng thái kịch bản (quyết định 4).

### Bước 2 — Đọc thư mục nội dung và URL theo dõi (thuần)

- [x] Xong
- **File:** `src/features/admin/content-dir.ts` (+ test), `src/features/admin/monitoring-links.ts` (+ test). Không `server-only`; dùng `node:fs/promises`, `node:path`, `yaml` (`parse`).
- **Tạo ra:**
  - `resolveContentRoot(env: string | undefined, cwd: string): string` — trống → `content/lessons`; tuyệt đối giữ nguyên; tương đối → `path.resolve(cwd, env)`.
  - `isValidSlug(slug: string): boolean` — `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`, dài ≤ 80.
  - `listLessons(root: string): Promise<ContentResult<ProductionLessonSummary[]>>` — `root` không tồn tại hoặc không phải thư mục → `unavailable`; mỗi thư mục con có tên hợp lệ `isValidSlug` **và** có `brief.yaml` hoặc `script.json` là một bài; bỏ qua symlink (`lstat`/`Dirent.isSymbolicLink()`); sắp theo `updatedAt` giảm dần. Lỗi đọc/parse của một bài → bài đó có `briefValid: false` hoặc `script: "invalid"`, không ném.
  - `readLesson(root: string, slug: string): Promise<ContentResult<ProductionLessonDetail> | { kind: "not-found" }>` — slug không hợp lệ → `not-found` **trước** khi chạm fs; `path.resolve(root, slug)` phải có `path.relative(root, dir)` không bắt đầu bằng `..` và không tuyệt đối; thư mục là symlink hoặc không tồn tại → `not-found`.
  - `ProductionLessonDetail = ProductionLessonSummary & { brief: BriefView | null; scriptData: ScriptView | null; approval: { by: string; at: string } | null }` với `BriefView = { topic: string; title: string; situation: string; cefr: string; speakers: { id: string; name: string; accent: string; role: string }[]; focus: string[] }` và `ScriptView = { lines: { id: string; speaker: string; text: string }[]; speakers: BriefView["speakers"]; vocab: { term: string; lineId: string }[]; keyPoints: string[]; focus: { point: string; lineIds: string[] }[] }`. Thu hẹp kiểu từ `unknown` bằng hàm kiểm tay (không `any`); thiếu trường bắt buộc → coi là hỏng.
  - `parseMonitoringUrl(value: string | undefined): string | null` — chỉ nhận `new URL(value)` có `protocol === "https:"`; còn lại `null`.
- **Test:** thư mục tạm (`fs.mkdtemp(os.tmpdir())`): (a) 2 bài hợp lệ + 1 thư mục `Bad_Name` → 2 bài, đúng `title`, `accents`, `script`; (b) `brief.yaml` YAML hỏng → `briefValid: false`, các bài khác vẫn có; `script.json` hỏng → `"invalid"`; (c) root trống → `ok` mảng rỗng; root không tồn tại → `unavailable`; (d) `readLesson` với `"../x"`, `"..%2F"`, `"a\\b"`, `"A"`, `""` → `not-found`; slug hợp lệ không tồn tại → `not-found`; (e) `parseMonitoringUrl`: `undefined`, `""`, `"javascript:alert(1)"`, `"http://x.io"`, `"not a url"` → `null`; `"https://eu.posthog.com/project/1"` → giữ nguyên; (f) `resolveContentRoot(undefined, "/r")` → `/r/content/lessons` (dùng `path.resolve` để so).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test types` → đạt.
- **AC:** "Đang sản xuất" đọc ở server; "Chỉ có khi chạy local"; trọng tâm review slug độc hại, file hỏng, URL lạ.

### Bước 3 — DAL server-only

- [x] Xong
- **File:** `src/features/admin/data.ts` — dòng đầu `import "server-only";`.
- **Dùng:** `requireAdmin(nextPath: string): Promise<CurrentUser>` (`src/lib/auth/session.ts`), `createServerSupabaseClient()` (`src/lib/supabase/server.ts`), các hàm bước 1–2. **Tạo ra:** 4 hàm ở mục 5. Mỗi hàm gọi `requireAdmin` **đầu tiên**. Root = `resolveContentRoot(process.env.NOIDI_CONTENT_DIR, process.cwd())`. `getMonitoringLinks` cũng gọi `requireAdmin("/admin/dashboard")` (async).
- **Skill:** `react-best-practices`: `server-cache-react` (bọc `listProductionLessons` bằng `cache()` của React để dashboard + layout không đọc đĩa hai lần), `async-parallel`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types lint` → đạt.
- **AC:** kiểm quyền ở server.

### Bước 4 — Khai báo menu và chuỗi

- [x] Xong
- **File:** `src/features/admin/nav.ts` (+ test), `src/content/admin.ts`.
- **Tạo ra:** `type AdminNavItem = { label: string; href: \`/admin/${string}\`; icon: LucideIcon }`; `export const adminNav: readonly AdminNavItem[] = [{ "Tổng quan", "/admin/dashboard", LayoutDashboard }, { "Bài học", "/admin/lessons", BookText }]` (label lấy từ `adminCopy`); `isActiveNavItem(pathname: string, href: string): boolean` — bằng nhau hoặc `pathname.startsWith(href + "/")`. Ghi chú đầu file: "Story sau thêm mục: thêm một phần tử vào đây và tạo page.tsx tương ứng."
- `src/content/admin.ts`: `export const adminCopy = { … }` chứa **mọi** chuỗi ở mục 6 (chép chính xác), các hàm nhỏ cho chuỗi có tham số (vd `scriptCommand(slug)`).
- **Test:** `isActiveNavItem("/admin/lessons/abc", "/admin/lessons")` true; `("/admin/lessonsx", "/admin/lessons")` false; `("/admin/dashboard", "/admin/dashboard")` true. Mọi `href` trong `adminNav` có file `src/app${href}/page.tsx` tồn tại (`fs.existsSync`) — chống link chết.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → đạt (test file tồn tại sẽ đạt sau bước 6–7; chạy lại cuối).
- **AC:** menu khai báo một chỗ, không link chết.

### Bước 5 — Layout, menu, ngăn kéo, khung trang

- [x] Xong
- **File (tạo trong `src/features/admin/components/`):** `admin-nav-links.tsx` (`"use client"`, `usePathname`, đọc `adminNav` trực tiếp — không truyền icon qua props từ server), `admin-sidebar.tsx` (server; `AdminSidebar({ footer }: { footer: ReactNode })`), `admin-account.tsx` (server, async: `getCurrentUser()`; null hoặc không admin → `null`; ngược lại email + 2 hành động — **không** redirect ở đây), `admin-drawer.tsx` (`"use client"`; `AdminDrawer({ children }: { children: ReactNode })` — nút ☰ + `<dialog>`; children là sidebar do server render), `admin-page.tsx` (`AdminPage({ title, breadcrumb, children }: { title: string; breadcrumb: { label: string; href?: string }[]; children: ReactNode })`), `state-notice.tsx`, `script-badge.tsx` (`ScriptBadge`, `StepBadge`). Tạo `src/app/admin/layout.tsx` ghép các phần theo mục 6; `AdminAccount` bọc `Suspense` (fallback `div.h-24 rounded-xl bg-mist animate-pulse motion-reduce:animate-none`).
- **Skill:** `composition-patterns`: `children-over-render-props` (drawer nhận sidebar làm children), `avoid-boolean-props` (`tone` thay vì `isError`); `react-best-practices`: `rendering-hoist-jsx`, `bundle-barrel-imports` (import icon từng cái từ `lucide-react`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → đạt.
- **AC:** layout chung, mục đang mở, ngăn kéo/Esc/bấm ngoài/focus, 44 px, `noindex`.

### Bước 6 — `/admin` và Dashboard

- [x] Xong
- **File:** `src/app/admin/page.tsx` (thay toàn bộ: chỉ `redirect("/admin/dashboard")` từ `next/navigation`, bỏ `metadata` riêng); `src/app/admin/dashboard/page.tsx`.
- **Làm gì:** trang không async; `AdminPage` + 3 khối, mỗi khối là async server component trong `Suspense` riêng gọi hàm DAL tương ứng (song song). Sau đó grep `adminDescription`, `authCopy.app.back` trong `src/`; xóa khóa không còn ai dùng khỏi `src/content/auth.ts`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → đạt.
- **AC:** redirect, dashboard, rỗng/lỗi DB, "Chỉ có khi chạy local".

### Bước 7 — Bài học và chi tiết bài

- [x] Xong
- **File:** `src/app/admin/lessons/page.tsx`, `src/app/admin/lessons/[slug]/page.tsx`.
- **Làm gì:** chi tiết: page không async, nhận `params: Promise<{ slug: string }>` (dùng `PageProps<"/admin/lessons/[slug]">`), truyền promise vào component con trong `Suspense`; con `await params`, gọi `getProductionLesson(slug)`; `not-found` → `notFound()`. `AdminPage` (breadcrumb + title) nằm trong component con vì title phụ thuộc dữ liệu. `metadata` tĩnh `{ title: "Bài học · Quản trị · NóiĐi" }`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test build` → đạt (build bắt lỗi Cache Components).
- **AC:** bảng bài, xem brief + kịch bản.

### Bước 8 — Trace, e2e, tài liệu

- [ ] Xong
- **`next.config.ts`:** thêm `outputFileTracingExcludes: { "/**": ["./content/**/*"] }` vào `nextConfig`.
- **`tests/e2e/e01-us08-admin.spec.ts`** (dùng `uniqueEmail`, `loginWithCode`, `runAdminRole` từ `tests/e2e/helpers/auth.ts`; `runAdminRole("revoke")` trong `finally`):
  1. Người học: `/admin`, `/admin/dashboard`, `/admin/lessons`, `/admin/lessons/standup-update-a2` → URL `/library?notice=no-admin`. Chưa đăng nhập (context mới): `/admin/lessons` → URL bắt đầu `/login?next=`.
  2. Admin 1280 px: `/admin` → `/admin/dashboard`; heading "Tổng quan"; `meta[name="robots"]` chứa `noindex`; link "Tổng quan" có `aria-current="page"`; ô "Đã xuất bản" hiện `2`; "Đang sản xuất" có `standup-update-a2`. Bấm "Bài học" → URL `/admin/lessons`, thấy 3 slug (`standup-update-a2`, `clarify-requirement-b1`, `push-back-deadline-b2`), breadcrumb có link "Quản trị". Bấm bài standup → thấy "Linh" và "Good morning everyone."; link "Bài học" vẫn `aria-current="page"`. Nút "Mở menu" không hiển thị.
  3. Admin 375 px: nút "Mở menu" hiển thị, menu trái ẩn; bấm → dialog "Menu quản trị" hiện, nút "Đóng menu" được focus; Esc → dialog ẩn, "Mở menu" được focus; mở lại, bấm điểm `(360, 300)` (nền) → đóng; mở lại, bấm "Bài học" → URL `/admin/lessons`, dialog đóng.
  4. Admin: `/admin/lessons/..%2F..%2Fpackage.json` và `/admin/lessons/khong-ton-tai` → thấy trang 404 (chữ "404" hoặc "could not be found"; không kiểm mã HTTP vì streaming).
- **`tests/e2e/e00-us02-auth.spec.ts`** (khối "cổng admin… thu quyền"): `toHaveURL(".../admin")` → `".../admin/dashboard"`; heading "Quản trị" → "Tổng quan".
- **`.env.example`:** sau `NOIDI_CONTENT_DIR`, thêm chú thích "Link mở từ dashboard admin (server, không bí mật; để trống thì ẩn)" + 2 biến mục 2 với giá trị mẫu.
- **`docs/context/architecture.md`:** dòng hiện trạng: "Admin CMS khung: `src/app/admin/` (layout + dashboard + lessons), menu khai báo ở `src/features/admin/nav.ts`, DAL `src/features/admin/data.ts` (server-only, `requireAdmin` mỗi hàm); admin đọc mọi `lesson` qua policy `is_admin()`"; thêm 2 biến vào mục Bí mật và môi trường. **`docs/context/design-system.md`:** thêm `AdminPage`, `StateNotice`, `ScriptBadge` vào bảng component.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs` → đạt. E2E: chưa xác minh được (điều phối viên chạy).

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| Redirect + layout chung | e2e | `e01-us08-admin.spec.ts` | 2 |
| Menu một chỗ, mục đang mở, không link chết | unit + e2e | `nav.test.ts`; spec 2 | `isActiveNavItem`; href có page; `aria-current` |
| Ngăn kéo, Esc, bấm ngoài, focus | e2e + ui-verifier | spec 3 | 375 px |
| Đọc `NOIDI_CONTENT_DIR`, "Chỉ có khi chạy local" | unit | `content-dir.test.ts` | (a)(c)(f) |
| Kiểm admin ở server, `noindex` | e2e | spec 1, 2; `e00-us02-auth.spec.ts` | người học, chưa đăng nhập, thu quyền |
| Rỗng / lỗi DB | unit + tay | `content-dir.test.ts` (c); tay: `npm run db:stop` → dashboard hiện lỗi | |
| Token, 44 px, tiếng Việt | ui-verifier + lint | | |
| Hash khớp pipeline | unit + pytest | `script-state.test.ts`, `test_lesson_approval.py` | fixture |
| RLS: người học tự query draft | pgTAP | `06_admin_read_lessons.test.sql` | đã có |
| Slug độc hại | unit + e2e | (d); spec 4 | |
| Thu quyền khi đang trong `/admin` | e2e | `e00-us02-auth.spec.ts` | |
| URL thiếu/`javascript:` | unit | `monitoring-links.test.ts` (e) | |
| Bản deploy kèm `content/` | build | mục 9 | grep trace |
| File hỏng | unit | (b) | |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox
```

Điều phối viên (ngoài sandbox): `node scripts/agents/verify.mjs db`; `node scripts/agents/verify.mjs e2e`; sau build: `grep -rl "content/lessons" .next/server/app/admin --include=*.nft.json` → **không có kết quả**.

## 10. Không được làm

- Không sửa migration/pgTAP/fixture đã chuẩn bị; không thêm thư viện ngoài `yaml`; không dùng `SUPABASE_SECRET_KEY`.
- Không kiểm quyền chỉ ở layout; không import `data.ts` hay `yaml` từ file `"use client"`.
- Không đổi `src/lib/auth/*`, `src/proxy.ts`, `pipeline/src/**`.
- Không hex/px rời; không chuỗi tiếng Việt nằm ngoài `src/content/admin.ts` (trừ dữ liệu bài).

## 11. Câu hỏi còn mở

(không có)
