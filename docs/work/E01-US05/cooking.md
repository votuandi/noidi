---
id: E01-US05
status: implemented
implementer: codex
updated: 2026-11-06
pr: https://github.com/votuandi/noidi/pull/14
---

# Cooking · E01-US05 · Admin: danh sách bài, duyệt và xuất bản

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:** nhóm "Trên hệ thống" + lọc trạng thái ở `/admin/lessons`; trang chi tiết `/admin/lessons/system/[slug]` (thông tin, kiểm duyệt, transcript, lịch sử); server action lưu checklist / xuất bản / gỡ bài gọi RPC đã có; Vitest; e2e.

**Không làm:** migration/SQL (đã xong, xem mục 2); trình phát xem trước; sửa câu/bản dịch; Thư viện người học; xóa bài; trường attribution.

## 2. Chuẩn bị (điều phối viên làm trước)

Không có gói npm hay biến môi trường mới.

### Đã chuẩn bị và sự thật đã kiểm

File đã làm sẵn — **không sửa**, sai thì báo Chặn:

| Đường dẫn | Nội dung |
| --- | --- |
| `supabase/migrations/20261106130000_lesson_review_publish.sql` | Bảng `lesson_review`, `lesson_status_event`; RPC `save_lesson_review`, `publish_lesson`, `archive_lesson`; `source`/`license` nullable; thêm giấy phép NC/ND; CHECK bài published; policy đọc bài archived cho người có `lesson_progress` |
| `supabase/tests/07_lesson_review_publish.test.sql` | pgTAP 24 ca — đã chạy, đạt |
| `src/lib/supabase/database.types.ts` | Đã sinh lại (`Tables<"lesson_review">`, `Tables<"lesson_status_event">`, `Functions` của 3 RPC; `lesson.source`/`license` là `string \| null`) |

Sự thật đã kiểm:

- Hợp đồng RPC (gọi bằng `client.rpc(name, args)` với phiên người dùng, không dùng secret key):
  - `save_lesson_review({ p_lesson_id, p_version, p_items, p_source, p_license })` — `p_items` là object đủ 6 khóa boolean `listened, timing, translation, tests, source_license, no_internal`; `p_source`/`p_license` chuỗi rỗng → `null`.
  - `publish_lesson({ p_lesson_id, p_version })` — chỉ từ `draft`/`archived`.
  - `archive_lesson({ p_lesson_id })` — chỉ từ `published`.
  - Lỗi: `error.code === "42501"` (không phải admin, `message: "forbidden"`); `error.code === "P0001"` với `message` ∈ `not_found, stale_version, invalid_items, invalid_transition, missing_content, checklist_incomplete, missing_source, missing_license, noncommercial_license`; `error.code === "23514"` (CHECK: bài đang published bị bỏ nguồn/đổi giấy phép NC).
- Admin đọc được mọi dòng `lesson`, `lesson_content`, `lesson_review`, `lesson_status_event` qua RLS (policy `is_admin()`).
- `revalidatePath(path, "layout")` trong Server Function cập nhật UI ngay và làm mới mọi trang con của layout đó (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidatePath.md:19,42`). Dùng `revalidatePath("/admin", "layout")` — dashboard đổi số đếm ngay.
- 2 bài seed (`repeat-on-call-b1`, `standup-delay-b1`) đang `published`, v1, `original-tts`/`owned`, chưa có checklist.

Bước e2e cần Supabase/Docker: người implement viết code, ghi "chưa xác minh được"; điều phối viên chạy ở mục 9.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/features/admin/review.ts` | tạo | Hằng số, hàm thuần (blocker, lỗi, transcript, lọc) | 1 |
| `src/features/admin/review.test.ts` | tạo | Vitest hàm thuần | 1 |
| `src/content/admin.ts` | sửa | Chuỗi mới trong khối `review` | 1 |
| `src/features/admin/data.ts` | sửa | `listSystemLessons`, `getSystemLesson` | 2 |
| `src/app/admin/lessons/system/actions.ts` | tạo | 3 server action | 3 |
| `src/app/admin/lessons/system/actions.test.ts` | tạo | Vitest action | 3 |
| `src/features/admin/components/lesson-status-badge.tsx` | tạo | Nhãn trạng thái bài DB | 4 |
| `src/features/admin/components/lesson-group-tabs.tsx` | tạo | Tab nhóm + chip lọc | 4 |
| `src/features/admin/components/system-lesson-list.tsx` | tạo | Bảng/thẻ bài DB | 4 |
| `src/app/admin/lessons/page.tsx` | sửa | Đọc `searchParams`, hiện nhóm | 4 |
| `src/app/admin/lessons/system/[slug]/page.tsx`, `not-found.tsx` | tạo | Trang chi tiết | 5 |
| `src/features/admin/components/review-form.tsx` | tạo (client) | Form checklist + nguồn/giấy phép | 5 |
| `src/features/admin/components/status-actions.tsx` | tạo (client) | Nút Xuất bản, Gỡ bài + hộp xác nhận | 5 |
| `tests/e2e/e01-us05-review-publish.spec.ts` | tạo | Luồng gỡ → xuất bản lại | 6 |
| `docs/context/architecture.md` | sửa | Một dòng về duyệt/xuất bản | 6 |

## 4. Dữ liệu

Đã xong (mục 2). Kiểu dùng trong TS — đặt ở `src/features/admin/review.ts`:

```ts
export const CHECKLIST_KEYS = ["listened", "timing", "translation", "tests", "source_license", "no_internal"] as const;
export type ChecklistKey = (typeof CHECKLIST_KEYS)[number];
export type ReviewItems = Record<ChecklistKey, boolean>;
export const SOURCES = ["original-tts", "original-recorded", "public-domain", "cc-licensed"] as const;
export const LICENSES = ["owned", "consent", "contract", "public-domain", "cc-by", "cc-by-sa", "cc-by-nc", "cc-by-nd", "cc-by-nc-sa", "cc-by-nc-nd"] as const;
export const COMMERCIAL_LICENSES = LICENSES.slice(0, 6);
export type LessonStatus = "draft" | "published" | "archived";
export type TranscriptLine = { id: string; speaker: string; text: string; vi: string };
export type ReviewActionState = { status: "idle" } | { status: "saved" } | { status: "error"; error: string };
```

## 5. API / hợp đồng (server action, `src/app/admin/lessons/system/actions.ts`, `"use server"`)

| Action | FormData | Gọi | Thành công |
| --- | --- | --- | --- |
| `saveReview(prev, form)` | `lessonId`, `version`, `slug`, checkbox tên = mỗi `ChecklistKey` (value `"on"`), `source`, `license` | `save_lesson_review` | `{ status: "saved" }` |
| `publishLesson(prev, form)` | `lessonId`, `version`, `slug` | `publish_lesson` | `{ status: "saved" }` |
| `archiveLesson(prev, form)` | `lessonId`, `slug` | `archive_lesson` | `{ status: "saved" }` |

Mỗi action: `await requireAdmin(\`/admin/lessons/system/${slug}\`)` (slug sai → `"/admin/lessons"`) **trước mọi thứ**; `lessonId` phải khớp UUID `/^[0-9a-f-]{36}$/i`, `version` là số nguyên ≥ 1, `source`/`license` rỗng hoặc thuộc `SOURCES`/`LICENSES` — sai → `{ status: "error", error: adminCopy.review.errors.invalid }`, không gọi RPC. Lỗi RPC → `{ status: "error", error: reviewErrorMessage(error) }`. Thành công → `revalidatePath("/admin", "layout")`. Exception bất ngờ → `errors.unknown`.

## 6. UI spec

Mọi chuỗi đặt trong `adminCopy.review` (`src/content/admin.ts`). Dùng lại: `AdminPage`, `StateNotice`, `Button` (`src/components/ui/button.tsx`), `ButtonLink` (`src/features/admin/components/button-link.tsx`), `LessonSection` (`lesson-header.tsx`), `formatAdminDate`, `adminCopy.statuses`.

### 6.1 `/admin/lessons` — nhóm và lọc

```
Bài học
[ Đang sản xuất ] [ Trên hệ thống ]          ← tab (link)
(nhóm hệ thống) Tất cả · Nháp · Đã xuất bản · Đã gỡ   ← chip lọc
┌ Bài ─────────── CEFR Giọng Thời lượng Trạng thái Phiên bản Cập nhật ┐
```

| Mục | Giá trị |
| --- | --- |
| URL | `?group=system` chọn nhóm hệ thống (mặc định nhóm sản xuất); `?group=system&status=draft\|published\|archived` lọc; giá trị lạ → coi như không có |
| Tab | `nav aria-label="Nhóm bài"`, 2 `Link` `inline-flex min-h-11 items-center rounded-full px-5 text-base font-semibold`; đang chọn `bg-ink text-white` + `aria-current="page"`; còn lại `bg-mist text-ink hover:bg-sun`; cách nhau `gap-2` |
| Chip lọc | `nav aria-label="Lọc theo trạng thái"`, 4 Link `min-h-11 rounded-full border border-ink/20 px-4 text-sm font-medium`; đang chọn `border-azure bg-azure text-white aria-current="page"`; `flex flex-wrap gap-2`, cách tab `mt-4` |
| Nhóm sản xuất | Giữ nguyên `ListHeading` + `LessonList` hiện có |
| Nhóm hệ thống | Mô tả `text-base text-ink-soft`: "Bài trong cơ sở dữ liệu. Mở một bài để kiểm duyệt, xuất bản hoặc gỡ." Bảng md+ giống bảng hiện có (`rounded-2xl border border-ink/10`, `thead bg-mist text-sm text-ink-soft`, ô `px-4 py-3`); cột: Bài (tiêu đề link → `/admin/lessons/system/<slug>` `min-h-11 font-semibold hover:text-azure` + slug `text-sm text-ink-soft`), CEFR, Giọng (`accent`), Thời lượng (`m:ss` từ `duration_ms`), Trạng thái (badge), Phiên bản (`v1`), Cập nhật (`formatAdminDate(updated_at)`). Dưới md: thẻ `rounded-2xl border border-ink/10 p-4`, dòng phụ `text-sm text-ink-soft` "B1 · en-US · 0:28 · v1" + badge `mt-2` |
| Badge trạng thái | `inline-flex min-h-7 items-center gap-1.5 rounded-full bg-mist px-3 text-sm font-medium text-ink` + icon `size-4`: draft `PencilLine text-azure`, published `CircleCheck text-good`, archived `Archive text-ink-soft`; chữ từ `adminCopy.statuses` |
| Loading | skeleton `h-28 animate-pulse rounded-2xl bg-mist motion-reduce:animate-none` (như `loading` hiện có) |
| Rỗng | `StateNotice`: không lọc "Chưa có bài nào trên hệ thống." (`adminCopy.emptySystem`); có lọc "Không có bài nào ở trạng thái này." |
| Lỗi DB | `StateNotice tone="error"` `adminCopy.databaseError` + `ButtonLink tone="mist" href="/admin/lessons?group=system"` "Tải lại" |

### 6.2 `/admin/lessons/system/[slug]`

```
Quản trị › Bài học › <tiêu đề>
<Tiêu đề>                         [badge trạng thái] v1
── Thông tin ───────────────── (dl 2 cột md+, 1 cột 375)
── Kiểm duyệt phiên bản v1 ───  6 checkbox, Nguồn ▾, Giấy phép ▾, [Lưu checklist]
   Lý do chặn (nếu có) · [Xuất bản] hoặc [Gỡ bài]
── Transcript ────────────────  A  Sorry, could you say that again?
                                   Xin lỗi, anh nói lại được không?
── Lịch sử trạng thái ────────  06/11/2026 14:03 · admin@x · Nháp → Đã xuất bản
```

| Mục | Giá trị |
| --- | --- |
| Breadcrumb | Quản trị (`/admin/dashboard`) › Bài học (`/admin/lessons?group=system`) › tiêu đề; `metadata.title` "Kiểm duyệt bài · Quản trị · NóiĐi" |
| Dưới tiêu đề | `-mt-5 flex flex-wrap items-center gap-2 text-sm text-ink-soft`: slug · badge · "v{n}" |
| Thông tin | `dl grid gap-x-8 gap-y-3 md:grid-cols-2`; `dt text-sm text-ink-soft`, `dd text-base text-ink`. Mục: Chủ đề (`topic`), CEFR, Giọng, Thời lượng (`m:ss`), Tốc độ nói ("{wpm} từ/phút"), Nguồn (nhãn hoặc "Chưa có"), Giấy phép (nhãn hoặc "Chưa có"), Phiên bản ("v{n}"), Cập nhật |
| Kiểm duyệt | `fieldset` + `legend` sr-only "Checklist kiểm duyệt"; mỗi mục `label flex min-h-11 items-center gap-3 text-base text-ink` + `input type=checkbox size-5 accent-azure` (`accent-azure` là lớp Tailwind màu token); 2 `select` `min-h-11 w-full rounded-xl border border-ink/20 bg-white px-3 text-base md:max-w-sm` có `label` `text-sm font-semibold text-ink`, lựa chọn đầu "Chưa chọn" (value rỗng); nút `Button tone="blue" type="submit"` "Lưu checklist" (pending: "Đang lưu…", disabled); lưu xong `p role="status" text-sm text-good` "Đã lưu checklist."; lỗi `p role="alert" text-sm text-bad`. Khối cách nhau `gap-6`. Ghi chú `text-sm text-ink-soft` khi bài published: "Bài đang xuất bản. Bỏ đánh dấu không gỡ bài." |
| Xuất bản | Chỉ khi status `draft`/`archived`. `blockers = publishBlockers(...)` tính từ dữ liệu **đã lưu**. Có blocker: `ul` id `publish-blockers` `text-sm text-bad` mỗi dòng icon `CircleAlert size-4` + chữ; nút `Button tone="blue"` "Xuất bản" `disabled` + `aria-describedby="publish-blockers"`. Không blocker: nút bật; pending "Đang xuất bản…" |
| Gỡ bài | Chỉ khi `published`. `Button tone="outlineInk"` "Gỡ bài" mở `<dialog>` theo mẫu `src/features/admin/components/script-run-panel.tsx:42-66` (`aria-labelledby`, `rounded-3xl bg-white p-6 backdrop:bg-ink/40`, Hủy được focus trước, Esc đóng). Tiêu đề `font-display text-2xl font-bold` "Gỡ bài này khỏi Thư viện?"; thân `text-base text-ink-soft` "Người học mới sẽ không thấy bài. Người đang học dở vẫn mở được phiên bản hiện tại."; nút "Hủy" và `Button tone="ink"` "Gỡ bài" |
| Transcript | `ol flex flex-col gap-4`; mỗi câu: người nói `text-sm font-semibold text-ink-soft` (`speaker`), câu `p lang="en" text-lg leading-relaxed text-ink`, bản dịch `p text-base text-ink-soft`. Không đọc được payload → `StateNotice` "Không đọc được nội dung phiên bản này." |
| Lịch sử | `ol divide-y divide-ink/10 rounded-2xl border border-ink/10`; mỗi dòng `p-4 text-sm`: `time` + " · " + email (thiếu → "Không rõ") + " · " + "{từ} → {đến}" (nhãn `adminCopy.statuses`). Rỗng: `text-sm text-ink-soft` "Chưa có thay đổi trạng thái nào." |
| Không có bài | `notFound()` → `not-found.tsx`: `StateNotice` "Không tìm thấy bài trên hệ thống." + `ButtonLink` "Về danh sách" `/admin/lessons?group=system` |
| Responsive | 375: mọi khối một cột, nút rộng tự nhiên, select full width; 768+: `dl` 2 cột; 1280: như 768 trong vùng nội dung admin |
| Chuyển động | Chỉ transition có sẵn của `Button`; không thêm |

Chữ cố định (đưa vào `adminCopy.review`):

- Checklist (thứ tự `CHECKLIST_KEYS`): "Nghe hết bài: không đọc sai, không vấp, giọng đúng người nói" · "Chữ chạy khớp tiếng, không lệch quá 100 ms ở 3 vị trí bất kỳ" · "Bản dịch tiếng Việt đúng nghĩa trong ngữ cảnh công việc" · "Làm thử toàn bộ bài test, mọi đáp án đều đúng và nghe ra được" · "Nguồn và giấy phép đã điền" · "Không có thông tin nội bộ công ty".
- Nguồn: `original-tts` "Kịch bản tự viết + TTS" · `original-recorded` "Thu âm người thật" · `public-domain` "Phạm vi công cộng" · `cc-licensed` "Có giấy phép Creative Commons".
- Giấy phép: `owned` "Của NóiĐi" · `consent` "Có văn bản đồng ý dùng thương mại" · `contract` "Hợp đồng lồng tiếng" · `public-domain` "Phạm vi công cộng" · `cc-by` "CC BY" · `cc-by-sa` "CC BY-SA" · `cc-by-nc` "CC BY-NC (phi thương mại)" · `cc-by-nd` "CC BY-ND (không phái sinh)" · `cc-by-nc-sa` "CC BY-NC-SA (phi thương mại)" · `cc-by-nc-nd` "CC BY-NC-ND (phi thương mại)".
- Blocker: `Còn ${n} mục checklist chưa đánh dấu.` · "Chưa có nguồn." · "Chưa có giấy phép." · `Giấy phép ${label} không cho dùng thương mại.` · "Chưa có nội dung cho phiên bản này."
- Lỗi (`errors`): forbidden "Bạn không có quyền làm việc này." · not_found "Không tìm thấy bài." · stale_version "Bài đã có phiên bản mới. Tải lại trang rồi kiểm duyệt lại." · invalid_transition "Trạng thái bài vừa thay đổi. Tải lại trang." · missing_content "Chưa có nội dung cho phiên bản này." · checklist_incomplete "Còn mục checklist chưa đánh dấu." · missing_source "Chưa có nguồn." · missing_license "Chưa có giấy phép." · noncommercial_license "Giấy phép này không cho dùng thương mại." · check (23514) "Bài đang xuất bản phải có nguồn và giấy phép dùng thương mại." · invalid "Dữ liệu gửi lên không hợp lệ." · unknown "Không lưu được. Thử lại sau."

## 7. Các bước thực hiện

### Bước 1 — Hàm thuần và chuỗi

- [x] Xong
- **File:** `src/features/admin/review.ts` (tạo, không `server-only`), `review.test.ts`, `src/content/admin.ts` (thêm khối `review` vào `adminCopy`).
- **Tạo ra:**
  - Hằng số/kiểu mục 4.
  - `publishBlockers(input: { review: ReviewItems | null; source: string | null; license: string | null; hasContent: boolean }): string[]` — thứ tự: nội dung, checklist, nguồn, giấy phép thiếu, giấy phép không thương mại.
  - `reviewErrorMessage(error: { code?: string; message?: string } | null): string` — ánh xạ mục 6.
  - `parseTranscript(payload: unknown): TranscriptLine[] | null` — `payload.segments` phải là mảng, mỗi phần tử có `id`, `speaker`, `text` chuỗi; `vi` không phải chuỗi → `""`; sai cấu trúc → `null`.
  - `parseStatusFilter(value: unknown): LessonStatus | null` và `parseGroup(value: unknown): "production" | "system"`.
  - `formatDurationMs(ms: number): string` → `m:ss` (28032 → "0:28", 74200 → "1:14").
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → đạt; test gồm: blocker đủ/thiếu từng loại + NC (`cc-by-nc` → chuỗi có "CC BY-NC"); `reviewErrorMessage({code:"P0001",message:"stale_version"})`, `{code:"42501"}`, `{code:"23514"}`, mã lạ → unknown; `parseTranscript` với payload seed rút gọn và payload hỏng; `parseStatusFilter("x") === null`.
- **AC:** 2, 3.

### Bước 2 — DAL đọc bài hệ thống

- [x] Xong
- **File:** `src/features/admin/data.ts` (sửa, thêm cạnh `getLessonStatusCounts`).
- **Tạo ra:**
  - `listSystemLessons(status: LessonStatus | null): Promise<{ kind: "ok"; data: SystemLessonSummary[] } | { kind: "error" }>` — `requireAdmin("/admin/lessons")`; select `id, slug, title, cefr, accent, duration_ms, status, version, updated_at`, `.eq("status", status)` khi có, `order("updated_at", { ascending: false })`; lỗi/exception → `error`.
  - `getSystemLesson(slug: string)` bọc `cache` — `requireAdmin` với đường dẫn như mục 5; slug không qua `isValidSlug` → `{ kind: "not-found" }`; đọc `lesson` (mọi cột) `.eq("slug", slug).maybeSingle()`; rồi **song song** (`Promise.all`) `lesson_content.payload` (lesson_id + version hiện hành, `maybeSingle`), `lesson_review` (cùng khóa, `maybeSingle`), `lesson_status_event` (`order created_at desc`, `limit 50`). Trả `{ kind: "ok", data: { lesson, transcript: parseTranscript(payload) , hasContent, review: ReviewItems | null, events } }` | `{ kind: "not-found" }` | `{ kind: "error" }`.
  - Export kiểu `SystemLessonSummary`, `SystemLessonDetail` (dùng `Tables<"lesson">` từ `@/lib/supabase/database.types` nếu file export `Tables`; nếu không, `Database["public"]["Tables"]["lesson"]["Row"]`).
- **Skill:** `react-best-practices`: `async-parallel`, `server-cache-react`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → đạt.
- **AC:** 1.

### Bước 3 — Server action

- [x] Xong
- **File:** `src/app/admin/lessons/system/actions.ts`, `actions.test.ts`.
- **Dùng:** `requireAdmin`, `createServerSupabaseClient` (`@/lib/supabase/server`), `revalidatePath` (`next/cache`), `reviewErrorMessage`, `CHECKLIST_KEYS`, `SOURCES`, `LICENSES`, `ReviewActionState`.
- **Làm gì:** theo mục 5. Checkbox không gửi = `false`. Không đọc email/người làm từ form (RPC lấy từ phiên).
- **Test** (mock như `src/app/admin/lessons/actions.test.ts`: `@/lib/auth/session`, `next/cache`, `@/lib/supabase/server` trả `{ rpc: vi.fn() }`):
  - `requireAdmin` ném → cả 3 action ném, `rpc` không được gọi.
  - `lessonId` sai, `version` "0", `license` "mit" → lỗi `invalid`, không gọi `rpc`.
  - `saveReview` gửi đúng `p_items` (6 khóa, checkbox thiếu = false) và `p_source: ""`.
  - `rpc` trả `{ error: { code: "P0001", message: "checklist_incomplete" } }` → error state với chuỗi tương ứng, `revalidatePath` không gọi.
  - Thành công → `revalidatePath("/admin", "layout")`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → đạt.
- **AC:** 1, 2, 6.

### Bước 4 — Danh sách và lọc

- [x] Xong
- **File:** `lesson-status-badge.tsx` (`LessonStatusBadge({ status }: { status: LessonStatus })`), `lesson-group-tabs.tsx` (`LessonGroupTabs({ group, status }: { group: "production" | "system"; status: LessonStatus | null })`), `system-lesson-list.tsx` (async server `SystemLessonList({ status })`), sửa `src/app/admin/lessons/page.tsx`.
- **Code hiện tại:** `LessonsPage()` không nhận props, render `ListHeading` + `LessonList` trong `Suspense`. Đổi thành `LessonsPage({ searchParams }: PageProps<"/admin/lessons">)`; một async component con trong `Suspense` `await searchParams`, gọi `parseGroup`/`parseStatusFilter`, render tab + nhóm tương ứng (cacheComponents: không await searchParams ở cấp page ngoài Suspense).
- **Skill:** `composition-patterns`: `architecture-avoid-boolean-props` (badge nhận `status`, không nhận cờ); `react-best-practices`: `server-serialization` (truyền tối thiểu xuống client).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → đạt.
- **AC:** 1, 6; Kỳ vọng.

### Bước 5 — Trang chi tiết

- [x] Xong
- **File:** `src/app/admin/lessons/system/[slug]/page.tsx`, `not-found.tsx`, `review-form.tsx` (client: `ReviewForm({ lessonId, version, slug, review, source, license }: …)` dùng `useActionState(saveReview, { status: "idle" })`), `status-actions.tsx` (client: `StatusActions({ lessonId, version, slug, status, blockers }: { …; blockers: string[] })`, hai `useActionState` cho `publishLesson`/`archiveLesson`; đóng dialog khi gửi).
- **Làm gì:** page theo mẫu `src/app/admin/lessons/[slug]/page.tsx` (component async trong `Suspense`, `params` là Promise); `kind: "not-found"` → `notFound()`; `kind: "error"` → `StateNotice` lỗi DB. Tính `blockers` ở server bằng `publishBlockers`. `key={\`${version}-${updated_at}\`}` cho `ReviewForm` để form đồng bộ sau khi lưu.
- **Skill:** `react-best-practices`: `rerender-derived-state` (blockers tính ở server, không state); `composition-patterns`: `patterns-explicit-variants` (StatusActions chọn nút theo `status`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types build` → đạt.
- **AC:** 2, 3, 4.

### Bước 6 — E2E và tài liệu

- [ ] Xong
- **File:** `tests/e2e/e01-us05-review-publish.spec.ts` (theo mẫu `tests/e2e/e01-us08-admin.spec.ts`: `loginWithCode`, `runAdminRole("grant"|"revoke")` trong `try/finally`, `test.setTimeout(90_000)`, viewport 1280×900), `docs/context/architecture.md` (thêm vào gạch đầu dòng Admin CMS: "Duyệt/xuất bản/gỡ bài DB qua RPC `save_lesson_review`/`publish_lesson`/`archive_lesson` (security definer, kiểm `is_admin()`); checklist theo phiên bản ở `lesson_review`, lịch sử ở `lesson_status_event`; route `/admin/lessons/system/[slug]`.").
- **Kịch bản e2e** (bài `standup-delay-b1`):
  1. Ghi số "Đã gỡ" trên `/admin/dashboard`.
  2. `/admin/lessons?group=system` thấy cả 2 bài seed; lọc "Đã xuất bản" vẫn thấy 2.
  3. Mở bài → "Gỡ bài" → dialog → "Gỡ bài" → badge "Đã gỡ"; dashboard "Đã gỡ" = cũ + 1.
  4. Nút "Xuất bản" disabled, thấy "Còn 6 mục checklist chưa đánh dấu.".
  5. Tick 6 mục → "Lưu checklist" → "Đã lưu checklist." → "Xuất bản" bật → bấm → badge "Đã xuất bản"; lịch sử có 2 dòng chứa email admin; dashboard "Đã gỡ" về như cũ.
  6. Người học thường mở `/admin/lessons/system/standup-delay-b1` → bị chuyển `/library?notice=no-admin`.
  - `finally`: thu hồi quyền admin. (Trạng thái DB cuối cùng giống ban đầu; nếu test giữa chừng hỏng, `npm run db:reset`.)
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → đạt; e2e: "chưa xác minh được" (điều phối viên chạy).
- **AC:** 1, 2, 4, 6; Kỳ vọng.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC1 chỉ admin, kiểm ở server | pgTAP · unit · e2e | `07_…test.sql` · `actions.test.ts` · e2e bước 6 | RPC 42501 cho người học/anon; action gọi `requireAdmin` trước `rpc`; người học bị chuyển trang |
| AC2 nút Xuất bản + NC | pgTAP · unit · e2e | `07` · `review.test.ts` · e2e 4–5 | `checklist_incomplete`, `missing_source`, `noncommercial_license`; `publishBlockers`; nút disabled kèm lý do |
| AC3 checklist theo phiên bản | pgTAP | `07` | v2 cần checklist mới; `stale_version` |
| AC4 gỡ bài, người đang học dở | pgTAP · e2e | `07` · e2e 3 | người có progress đọc archived; người khác không |
| AC5 RLS draft/archived | pgTAP | `06`, `07` | người học/anon đếm 0 |
| AC6 dashboard | unit · e2e | `actions.test.ts` · e2e 3, 5 | `revalidatePath("/admin","layout")`; số đếm đổi |
| Review: client gọi thẳng RPC/insert bằng phiên người học | pgTAP | `07` | 42501 cho RPC, insert `lesson_review`, `lesson_status_event` |
| Review: tab cũ xuất bản phiên bản cũ | pgTAP · unit | `07` · `review.test.ts` | `stale_version` → chuỗi tiếng Việt |
| Review: bỏ tick sau khi published | pgTAP (CHECK) · tay | `07` | bài vẫn published; ghi chú hiện |
| Review: tham số lạ | unit · pgTAP | `actions.test.ts` · `07` | license "mit" bị chặn trước RPC; CHECK DB |
| Review: slug không tồn tại / DB lỗi | tay | — | trang not-found; `StateNotice` lỗi |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox
```

Ngoài sandbox (điều phối viên): `npm run db:reset` → `npm run db:test` → `npx playwright test tests/e2e/e01-us05-review-publish.spec.ts tests/e2e/e01-us08-admin.spec.ts`.

## 10. Không được làm

- Không sửa file ở mục 2 (migration, pgTAP, `database.types.ts`), không tạo migration mới.
- Không dùng `SUPABASE_SECRET_KEY`/service role trong code story này.
- Không thêm thư viện; không sửa trang bài local `src/app/admin/lessons/[slug]/*`.
- Không gate thao tác bằng `NOIDI_ADMIN_PIPELINE`.

## 11. Câu hỏi còn mở

(không có)
